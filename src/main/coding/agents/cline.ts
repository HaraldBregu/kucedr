import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { promisify } from 'node:util';
import {
	Agent,
	createDefaultExecutors,
	createDefaultTools,
	createTool,
	getProviderAuthHandler,
	getProviderAuthStorageId,
	Llms,
	loginAndSaveProviderOAuthCredentials,
	ProviderSettingsManager,
	RuntimeOAuthTokenManager,
} from '@cline/sdk';
import type { AgentModule, HostIO, SdkAdapter } from '../host/protocol';
import { callTool } from '../host/tools';
import { EXCLUDED, excluded } from './excluded';
import { hidden } from './hidden';
import { EFFORTS, nearest } from './nearest';
import { shorten } from './shorten';
import { shown } from './shown';
import { skillsExecutor } from '../skills/executor';
import { packageVersion } from '../version';
import { phrase } from '../../phrase';

const READ_ONLY = ['read_files', 'search_codebase', 'skills'];
const OAUTH: Record<string, () => string> = {
	cline: () => phrase('agentAccount', { name: 'Cline' }),
	'openai-codex': () => phrase('agentSubscription', { name: 'ChatGPT' }),
	oca: () => 'Oracle Code Assist',
};
// Cline's own words for its plan mode.
const PLAN =
	'You are in PLAN MODE — explore, analyze, and present a plan; do not make changes. Read and search the project to inspect it, and put any change in your plan so it can run after the user switches to act mode.';
type AgentMessage =NonNullable<ConstructorParameters<typeof Agent>[0]['initialMessages']>[number];

// Every use of Cline starts here, so this is where its own folder moves from the user's ~/.cline,
// with their settings, hooks and data, to Kucedr's data.
const settings = (home: string): ProviderSettingsManager => {
	process.env.CLINE_DIR = path.join(home, 'cline');
	return new ProviderSettingsManager({ filePath: path.join(home, 'providers.json') });
};

const signedIn = (manager: ProviderSettingsManager): string[] =>
	Object.keys(OAUTH).filter((id) => getProviderAuthHandler(id)?.isConfigured(manager.getProviderSettings(id)));

const ask = async (io: HostIO, question: string, options?: readonly string[]): Promise<string> => {
	const response = await io.ask({
		toolName: 'login',
		input: question,
		kind: 'input',
		questions: [{ id: 'answer', question, ...(options ? { options } : {}) }],
	});
	const answer = response.answers?.answer;
	if (!response.approved || !answer) throw new Error(phrase('agentSignInCancelled'));
	return answer;
};

// Signs in to a Cline account, a ChatGPT subscription or Oracle Code Assist. The tokens stay in
// Cline's provider settings under Kucedr's data.
const login: AgentModule['login'] = async (home, _apiKey, io) => {
	const name = await ask(io, phrase('clineChooseAccount'), Object.values(OAUTH).map((label) => label()));
	const id = Object.keys(OAUTH).find((key) => OAUTH[key]() === name) ?? name;
	await loginAndSaveProviderOAuthCredentials(settings(home), id, {
		callbacks: {
			onAuth: ({ url, instructions }) => io.auth({ type: 'auth-url', url, ...(instructions ? { instructions } : {}) }),
			onPrompt: (prompt) => ask(io, prompt.message),
			onProgress: (message) => io.auth({ type: 'progress', message }),
		},
	});
	return { configured: true, type: 'oauth', source: id };
};

const logout = async (home: string, account?: string): Promise<void> => {
	if (!account) return rm(path.join(home, 'providers.json'), { force: true });
	const manager = settings(home);
	const state = manager.read();
	delete state.providers[getProviderAuthStorageId(account) ?? account];
	if (state.lastUsedProvider === account) delete state.lastUsedProvider;
	manager.write(state);
};

// Models of every provider Cline is signed in to, as "provider/model".
const catalog: AgentModule['catalog'] = async (home) => {
	const ids = signedIn(settings(home));
	const models = await Promise.all(
		ids.map(async (id) =>
			Object.entries(await Llms.getModelsForProvider(id)).map(([model, info]) => ({
				id: `${id}/${model}`,
				name: `${OAUTH[id]()} · ${info.name ?? model}`,
				reasoning: info.capabilities?.includes('reasoning') === true,
				contextWindow: info.contextWindow ?? 0,
				// The reasoning efforts Cline's SDK takes, with none as off.
				thinkingLevels: info.capabilities?.includes('reasoning')
					? (['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const)
					: (['off'] as const),
			}))
		)
	);
	return {
		...(ids.length ? { account: 'oauth' as const } : {}),
		accounts: ids.map((id) => ({ id, name: OAUTH[id]() })),
		models: models.flat(),
	};
};

const git = async (folder: string, args: string[]): Promise<string> =>
	(await promisify(execFile)('git', ['-C', folder, ...args], { windowsHide: true })).stdout.trim();

// Cline's --worktree: the session works in a detached git worktree of the folder's repository, under Kucedr's data,
// made on its first turn and kept for the next. Changes not yet committed in the folder are not in it.
const worktree = async (home: string, sessionId: string, cwd: string, io: HostIO): Promise<string> => {
	const root = await git(cwd, ['rev-parse', '--show-toplevel']).catch(() => {
		throw new Error(phrase('clineWorktreeGit'));
	});
	const tree = path.join(home, 'worktrees', sessionId.replace(/[^\w-]/g, ''));
	if (!existsSync(tree)) {
		const ignored = (file: string): Promise<boolean> => git(cwd, ['check-ignore', file]).then(Boolean, () => false);
		if ((await ignored(cwd)) || ((await ignored(path.join(cwd, 'new'))) && !(await ignored(path.join(root, 'new'))))) throw new Error("This bot's folder is one that git ignores, so a worktree would not keep its work. Turn Worktree off, or pick another folder.");
		await git(root, ['worktree', 'add', '--detach', tree]);
		io.emit({ type: 'text-delta', delta: `${phrase('clineWorktree', { tree })}\n\n` });
	}
	return path.join(tree, path.relative(root, cwd));
};

// Cline runs in this process with a provider it is signed in to. Its history is kept under
// Kucedr's data, and every tool that changes or runs something asks Kucedr first.
const runCline: SdkAdapter = async (run, io) => {
	const manager = settings(run.home);
	const ids = signedIn(manager);
	if (!ids.length) throw new Error(phrase('agentSignInFirst', { name: 'Cline' }));
	const [chosen, ...rest] = (run.modelId ?? '').split('/');
	if (run.modelId && !(ids.includes(chosen) && rest.length)) throw new Error(phrase('clineModelGone', { model: run.modelId }));
	const providerId = run.modelId ? chosen : ids[0];
	const modelId = rest.join('/') || (await Llms.getProvider(providerId))?.defaultModelId;
	if (!modelId) throw new Error(phrase('clineNoModel', { providerId }));
	const token = await new RuntimeOAuthTokenManager({ providerSettingsManager: manager }).resolveProviderApiKey({
		providerId,
	});
	if (!token) throw new Error(phrase('agentSignInAgain', { name: 'Cline' }));
	const sessionId = run.sessionId ?? randomUUID();
	const file = path.join(run.home, 'sessions', `${sessionId.replace(/[^\w-]/g, '')}.json`);
	const history = run.sessionId
		? await readFile(file, 'utf8')
				.then((content) => JSON.parse(content) as AgentMessage[])
				.catch(() => [])
		: [];
	const cwd = run.worktree && !run.readOnly ? await worktree(run.home, sessionId, run.cwd, io) : run.cwd;
	await mkdir(cwd, { recursive: true });
	process.chdir(cwd);
	const skills = run.skills ?? [];
	// Cline's plan mode: it reads and edits nothing. Without the runtime's guard against commands that write, it runs none.
	const edits = !run.readOnly && !run.plan;
	const system = [run.system, `You work in the folder ${cwd}. Give paths in full.`, run.plan ? PLAN : ''].filter(Boolean).join('\n\n');
	const tools = createDefaultTools({
		executors: { ...createDefaultExecutors(), skills: skillsExecutor(skills) },
		cwd,
		enableReadFiles: true,
		enableSearch: true,
		enableBash: edits,
		enableEditor: edits,
		enableApplyPatch: edits,
		enableWebFetch: false,
		enableSkills: skills.length > 0,
		// Nobody can answer mid-turn: Cline asks its questions in its reply, which the chat agent reads.
		enableAskQuestion: false,
	});
	const own = (run.tools?.list ?? []).map(({ name, description, inputSchema }) =>
		createTool({ name, description, inputSchema, execute: (input: unknown, { signal }) => callTool(run.tools!, name, input, signal) })
	);
	const headers = Llms.resolveProviderRequestHeaders({
		providerId,
		sessionId,
		defaultSource: 'cli',
		coreVersion: packageVersion('@cline/core') ?? 'unknown',
		openAiCodex: { accessToken: token.apiKey, ...(token.accountId ? { accountId: token.accountId } : {}) },
	});
	const steering: string[] = [];
	const info = (await Llms.getModelsForProvider(providerId))[modelId];
	const efforts = EFFORTS.filter(
		(effort) => effort !== 'none' && info?.reasoningOptions?.some((option) => option.type === 'effort' && option.values.some((value) => value === effort))
	);
	// The files a call names, a patch's too: Cline takes a patch in a shell wrapper, in a fence and with no first line as well.
	const paths = (input: unknown): string[] => {
		const value = (input ?? {}) as Record<string, unknown>;
		const found = [value.path, value.file_path, ...(Array.isArray(value.paths) ? value.paths : [])];
		const patch = typeof input === 'string' ? input : value.input;
		if (typeof patch === 'string')
			for (const match of patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): ([^\n]+)/gm)) found.push(match[1].trim());
		return found.filter((item): item is string => typeof item === 'string').map((item) => path.resolve(cwd, item));
	};
	// In a worktree the excluded folders are at its own places too, and those of earlier turns are still there.
	const inside = { ...run, cwd, excluded: run.excluded?.flatMap((folder) => [folder, cwd === run.cwd ? path.join(run.home, 'worktrees') : path.resolve(cwd, path.relative(realPath(run.cwd), realPath(folder)))]) };
	const agent = new Agent({
		providerId,
		modelId,
		apiKey: token.apiKey,
		prepareTurn: shorten(info?.maxInputTokens ?? info?.contextWindow ?? 128_000),
		...(info?.capabilities?.includes('reasoning')
			? { modelOptions: run.thinking === 'off' ? { thinking: false } : { reasoningEffort: nearest(run.thinking, efforts) ?? run.thinking } }
			: {}),
		...(headers ? { headers } : {}),
		tools: [...tools, ...own],
		toolPolicies: Object.fromEntries([
			...tools.map((tool) => [tool.name, { autoApprove: false }]),
			...own.map((tool) => [tool.name, { autoApprove: true }]),
		]),
		requestToolApproval: async (request) => {
			// read_files also takes its paths bare, as one string or a list.
			const named = request.toolName === 'read_files' ? { files: request.input } : request.toolName === 'apply_patch' ? { files: paths(request.input) } : request.input;
			if (excluded(inside, named)) return { approved: false, reason: EXCLUDED };
			if (READ_ONLY.includes(request.toolName))
				return hidden({ ...run, cwd }, request.input) ? { approved: false, reason: 'Kucedr keeps keys and sign-ins there.' } : { approved: true };
			const commands = request.toolName === 'run_commands' && (request.input as { commands?: unknown } | null)?.commands;
			const summary =
				Array.isArray(commands) && commands.every((item) => typeof item === 'string') ? commands.join(' && ') : shown(request.toolName, request.input);
			const approved = await io.approve(request.toolName, { command: summary });
			return approved ? { approved } : { approved, reason: 'The user declined this.' };
		},
		consumePendingUserMessage: () => steering.splice(0).join('\n\n') || undefined,
		systemPrompt: system,
		toolContextMetadata: { modelSupportsImages: !info?.capabilities || info.capabilities.includes('images') },
		...(history.length ? { initialMessages: history } : {}),
	});
	io.saveSession(sessionId);
	// Cline takes corrections until its last turn ends; the chat agent's next one starts a new turn.
	let accepting = true;
	io.onSteer((text) => {
		if (!accepting) return false;
		steering.push(text);
		agent.notifyPendingUserMessage();
		return true;
	});
	io.signal.addEventListener('abort', () => agent.abort(new Error(phrase('harnessCancelled', { name: 'Cline' }))), { once: true });
	// Each turn of the loop starts a new paragraph of the session's text.
	let spoke = false;
	let gap = false;
	const retries = run.retries ?? 6;
	let mistakes = 0;
	let worked = false;
	agent.subscribe((event) => {
		if (event.type === 'turn-started') gap = spoke;
		else if (event.type === 'turn-finished' && event.toolCallCount) {
			mistakes = worked ? 0 : mistakes + 1;
			worked = false;
			if (mistakes === retries) agent.abort();
		} else if (event.type === 'assistant-text-delta') {
			if (gap) io.emit({ type: 'text-delta', delta: '\n\n' });
			gap = false;
			spoke = true;
			io.emit({ type: 'text-delta', delta: event.text });
		} else if (event.type === 'assistant-reasoning-delta' && !event.redacted)
			io.emit({ type: 'thinking-delta', delta: event.text });
		else if (event.type === 'tool-started') {
			const { toolCallId, toolName, input } = event.toolCall;
			const value = (input ?? {}) as Record<string, unknown>;
			if (toolName === 'run_commands')
				io.emit({
					type: 'command-start',
					commandId: toolCallId,
					command: Array.isArray(value.commands) ? value.commands.join(' && ') : String(value.command ?? ''),
				});
			else io.emit({ type: 'tool-start', toolCallId, toolName });
		} else if (event.type === 'tool-finished') {
			const { toolCallId, toolName, input } = event.toolCall;
			const failed = JSON.stringify(event.message.content).includes('"isError":true');
			if (!failed) worked = true;
			if (toolName === 'run_commands') {
				const result = event.message.content.find((part) => part.type === 'tool-result');
				const output = result?.type === 'tool-result' ? result.output : undefined;
				if (output !== undefined && output !== '')
					io.emit({
						type: 'command-output',
						commandId: toolCallId,
						delta: typeof output === 'string' ? output : JSON.stringify(output, null, 2),
					});
				// Cline marks a failed or stopped command in its output, not as a tool error.
				const commandFailed =
					failed || (Array.isArray(output) && output.some((item) => (item as { success?: unknown }).success === false));
				io.emit({
					type: 'command-end',
					commandId: toolCallId,
					exitCode: commandFailed ? 1 : 0,
					cancelled: io.signal.aborted,
					truncated: false,
				});
			} else
				io.emit({
					type: 'tool-end',
					toolCallId,
					toolName,
					isError: failed,
					...((toolName === 'editor' || toolName === 'apply_patch') && !failed ? { paths: paths(input) } : {}),
				});
		}
	});
	let result = await agent.run(
		run.files?.length
			? {
					id: randomUUID(),
					role: 'user',
					content: [
						{ type: 'text', text: run.input },
						...run.files.map((file) => ({ type: 'image' as const, image: file.base64, mediaType: file.mimeType })),
					],
					createdAt: Date.now(),
				}
			: run.input
	);
	// A correction that came as the turn ended was never picked up; it starts the next turn.
	while (steering.length && !io.signal.aborted && result.status !== 'aborted')
		result = await agent.continue(steering.splice(0).join('\n\n'));
	accepting = false;
	// The session's running totals, from what Cline notes on each of its replies; the cost is its own figure.
	const spent = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, cost: 0 };
	for (const { metrics } of result.messages) {
		spent.inputTokens += metrics?.inputTokens ?? 0;
		spent.outputTokens += metrics?.outputTokens ?? 0;
		spent.cachedTokens += metrics?.cacheReadTokens ?? 0;
		spent.cost += metrics?.cost ?? 0;
	}
	const { cost, ...tokens } = spent;
	io.emit({ type: 'usage', ...tokens, ...(cost > 0 ? { cost } : {}) });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(`${file}.tmp`, JSON.stringify(result.messages), { mode: 0o600 });
	await rename(`${file}.tmp`, file);
	if (mistakes >= retries) throw new Error(phrase('clineMistakes', { count: mistakes }));
	if (io.signal.aborted || result.status === 'aborted') throw new Error(phrase('harnessCancelled', { name: 'Cline' }));
	if (result.error) throw result.error;
	return result.outputText;
};

const deleteSession: AgentModule['deleteSession'] = async (home, id) => {
	await rm(path.join(home, 'sessions', `${id.replace(/[^\w-]/g, '')}.json`), { force: true });
	// The session's worktree goes with it, unless it holds work that is nowhere else: changes not committed, or commits on no branch.
	const tree = path.join(home, 'worktrees', id.replace(/[^\w-]/g, ''));
	if (!existsSync(tree)) return;
	const work = await git(tree, ['status', '--porcelain'])
		.then((changes) => changes || git(tree, ['rev-list', '-n', '1', 'HEAD', '--not', '--branches', '--tags', '--remotes']))
		.catch(() => 'unknown');
	if (!work) await git(tree, ['worktree', 'remove', '--force', tree]).catch(() => undefined);
};

export default { run: runCline, login, logout, catalog, deleteSession } satisfies AgentModule;
