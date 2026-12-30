import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
	createAgentSession,
	DefaultResourceLoader,
	ModelRuntime,
	SessionManager,
	SettingsManager,
	type AgentSession,
	type ExtensionFactory,
	type SessionEntry,
	type SessionTreeNode,
	type ToolDefinition,
} from '@earendil-works/pi-coding-agent';
import { CODING_THINKING_LEVELS } from '../../../shared/coding_types';
import type { AgentModule, HostIO, SdkAdapter } from '../host/protocol';
import { callTool } from '../host/tools';
import { EXCLUDED, excluded } from './excluded';
import { hidden } from './hidden';
import { shown } from './shown';
import { phrase } from '../../phrase';

const READ_ONLY = ['read', 'grep', 'find', 'ls'];
// The words of Pi's own plan-mode extension. Its bash allowlist is not carried over: plan mode has the read-only tools.
const PLAN = `[PLAN MODE ACTIVE]
You are in plan mode - a read-only exploration mode for safe code analysis. Edit, write and bash are disabled.

Create a detailed numbered plan under a "Plan:" header:

Plan:
1. First step description
2. Second step description
...

Do NOT attempt to make changes - just describe what you would do.`;

type Interaction = Parameters<ModelRuntime['login']>[2];
type Prompt = Parameters<Interaction['prompt']>[0];

const open = (home: string): Promise<ModelRuntime> =>
	ModelRuntime.create({
		authPath: path.join(home, 'agent', 'auth.json'),
		modelsPath: null,
		refreshOnCreate: false,
	});

const signedIn = async (runtime: ModelRuntime): Promise<string[]> =>
	(await runtime.listCredentials()).map((credential) => credential.providerId);

const providerName = (runtime: ModelRuntime, id: string): string => runtime.getProvider(id)?.name ?? id;

// Pi's login prompts go to Settings as questions; a select answer comes back as its label.
const ask = async (io: HostIO, prompt: Prompt, provider?: string): Promise<string> => {
	const options = prompt.type === 'select' ? prompt.options : undefined;
	const answer = io
		.ask({
			toolName: 'login',
			input: prompt.message,
			kind: 'input',
			questions: [
				{
					id: 'answer',
					question: prompt.message,
					...(options ? { options: options.map((o) => o.label) } : {}),
					...(prompt.type === 'secret' ? { secret: true, ...(provider ? { provider } : {}) } : {}),
				},
			],
		})
		.then((response) => {
			const value = response.answers?.answer;
			if (!response.approved || !value) throw new Error(phrase('agentSignInCancelled'));
			return options?.find((option) => option.label === value)?.id ?? value;
		});
	const { signal } = prompt;
	if (!signal) return answer;
	return Promise.race([
		answer,
		new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })),
	]);
};

// The same id on every sign-in from this installation, as OpenAI's login requires.
const deviceId = (home: string): string => {
	const file = path.join(home, 'agent', 'device-id');
	try {
		return readFileSync(file, 'utf8').trim();
	} catch {
		const id = randomUUID();
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, id);
		return id;
	}
};

// Signs in to one of Pi's providers with its subscription or an API key. Each sign-in stays in Pi's
// auth.json under Kucedr's data, next to the others.
const login: AgentModule['login'] = async (home, _apiKey, io) => {
	const runtime = await open(home);
	const providers = runtime
		.getProviders()
		.filter((provider) => provider.auth.oauth || provider.auth.apiKey?.login)
		.sort((left, right) => left.name.localeCompare(right.name));
	const id = await ask(io, {
		type: 'select',
		message: phrase('agentChooseProvider', { name: 'Pi' }),
		options: providers.map((provider) => ({ id: provider.id, label: provider.name })),
	});
	const interaction: Interaction = {
		signal: io.signal,
		prompt: (prompt) => ask(io, prompt, id),
		notify: (event) => {
			if (event.type === 'auth_url')
				io.auth({ type: 'auth-url', url: event.url, ...(event.instructions ? { instructions: event.instructions } : {}) });
			else if (event.type === 'device_code')
				io.auth({
					type: 'device-code',
					userCode: event.userCode,
					verificationUri: event.verificationUri,
					...(event.expiresInSeconds ? { expiresInSeconds: event.expiresInSeconds } : {}),
				});
			else if (event.type === 'info')
				io.auth({ type: 'info', message: event.message, ...(event.links?.[0] ? { url: event.links[0].url } : {}) });
			else if (event.type === 'progress') io.auth({ type: 'progress', message: event.message });
		},
	};
	const { oauth, apiKey } = runtime.getProvider(id)?.auth ?? {};
	const type =
		oauth && apiKey?.login
			? ((await ask(io, {
					type: 'select',
					message: phrase('agentSignInWith', { name: providerName(runtime, id) }),
					options: [
						{ id: 'oauth', label: oauth.loginLabel ?? oauth.name },
						{ id: 'api_key', label: apiKey.name },
					],
				})) as 'oauth' | 'api_key')
			: oauth
				? 'oauth'
				: 'api_key';
	await runtime.login(id, type, interaction, { agentName: 'Kucedr', getDeviceId: () => deviceId(home) });
	await runtime.settleCredentialWrites();
	return { configured: true, type, source: id };
};

const logout = async (home: string, account?: string): Promise<void> => {
	const runtime = await open(home);
	for (const id of account ? [account] : await signedIn(runtime)) await runtime.logout(id);
};

// Models of every provider Pi is signed in to, as "provider/model".
const catalog: AgentModule['catalog'] = async (home) => {
	const runtime = await open(home);
	const ids = await signedIn(runtime);
	return {
		...(ids.length ? { account: 'oauth' as const } : {}),
		accounts: ids.map((id) => ({ id, name: providerName(runtime, id) })),
		models: ids.flatMap((id) =>
			runtime.getModels(id).map((model) => ({
				id: `${id}/${model.id}`,
				name: `${providerName(runtime, id)} · ${model.name}`,
				reasoning: model.reasoning,
				contextWindow: model.contextWindow,
				// Pi's own rule: a level the model maps to null is out, xhigh and max only where it maps them.
				thinkingLevels: model.reasoning
					? CODING_THINKING_LEVELS.filter((level) => {
							const mapped = (model.thinkingLevelMap as Record<string, unknown> | undefined)?.[level];
							return mapped !== null && ((level !== 'xhigh' && level !== 'max') || mapped !== undefined);
						})
					: ['off' as const],
			}))
		),
	};
};

// Pi runs in this process with a provider it is signed in to, keeps its settings and
// sessions under Kucedr's data, and asks Kucedr before any tool that changes or runs something.
const runPi: SdkAdapter = async (run, io) => {
	const agentDir = path.join(run.home, 'agent');
	const sessionDir = path.join(run.home, 'sessions');
	const runtime = await open(run.home);
	if (!(await signedIn(runtime)).length) throw new Error(phrase('agentSignInFirst', { name: 'Pi' }));
	const [provider, ...rest] = (run.modelId ?? '').split('/');
	// ponytail: without a "provider/model" id, Pi picks its default model of a signed-in provider.
	const model = runtime.getModel(provider, rest.join('/'));
	if (run.modelId && !model) throw new Error(phrase('agentModelGone', { name: 'Pi', model: run.modelId }));

	const { tools } = run;
	const own = (tools?.list ?? []).map(({ name, description, inputSchema }): ToolDefinition => ({
		name,
		label: name,
		description,
		parameters: inputSchema as unknown as ToolDefinition['parameters'],
		execute: async (_id, input, signal) => ({ content: [{ type: 'text', text: await callTool(tools!, name, input, signal) }], details: {} }),
	}));
	const names = own.map((tool) => tool.name);
	const gate: ExtensionFactory = (pi) => {
		pi.on('tool_call', async (event) => {
			if (names.includes(event.toolName)) return undefined;
			if (excluded(run, event.input)) return { block: true, reason: EXCLUDED };
			if (READ_ONLY.includes(event.toolName))
				return hidden(run, event.input) ? { block: true, reason: 'Kucedr keeps keys and sign-ins there.' } : undefined;
			if (run.readOnly) return { block: true, reason: 'This session is read only.' };
			const approved = await io.approve(event.toolName, { command: shown(event.toolName, event.input) });
			return approved ? undefined : { block: true, reason: 'The user declined this.' };
		});
	};
	// A cloned repo's .pi/ settings and extensions are not trusted: an extension is code that would
	// run in the worker before the model is asked anything. The gate still loads as a factory.
	const settingsManager = SettingsManager.inMemory({}, { projectTrusted: false });
	const resourceLoader = new DefaultResourceLoader({
		cwd: run.cwd,
		agentDir,
		settingsManager,
		extensionFactories: [gate],
		noExtensions: true,
		// Only Kucedr's skills, each from its own folder: the repo's and the user's own Pi skills stay out.
		noSkills: true,
		additionalSkillPaths: (run.skills ?? []).map((skill) => skill.folder),
		noPromptTemplates: true,
		noThemes: true,
		agentsFilesOverride: ({ agentsFiles }) => ({ agentsFiles: agentsFiles.filter((file) => !hidden(run, file.path)) }),
		...(run.system || run.plan ? { appendSystemPrompt: [run.system, run.plan ? PLAN : ''].filter(Boolean) as string[] } : {}),
	});
	await resourceLoader.reload();
	const existing = run.sessionId && SessionManager.findById(run.cwd, run.sessionId, sessionDir);
	const sessionManager = existing
		? SessionManager.open(existing, sessionDir)
		: SessionManager.create(run.cwd, sessionDir);
	const fresh = run.defaultModel
		? (await createAgentSession({ cwd: agentDir, agentDir, modelRuntime: runtime, sessionManager: SessionManager.inMemory(agentDir), settingsManager })).session
		: undefined;
	const named = model ?? fresh?.model;
	fresh?.dispose();
	const { session } = await createAgentSession({
		cwd: run.cwd,
		agentDir,
		modelRuntime: runtime,
		...(named ? { model: named } : {}),
		thinkingLevel: run.thinking,
		...(run.readOnly || run.plan ? { tools: [...READ_ONLY, ...names] } : {}),
		customTools: own,
		resourceLoader,
		sessionManager,
		settingsManager,
	});
	io.saveSession(sessionManager.getSessionId());
	const paths = new Map<string, string>();
	// Each assistant message starts a new paragraph of the session's text.
	let spoke = false;
	let gap = false;
	session.subscribe((event) => {
		if (event.type === 'message_start') gap = spoke;
		else if (event.type === 'message_update') {
			const delta = event.assistantMessageEvent;
			if (delta.type === 'text_delta') {
				if (gap) io.emit({ type: 'text-delta', delta: '\n\n' });
				gap = false;
				spoke = true;
				io.emit({ type: 'text-delta', delta: delta.delta });
			} else if (delta.type === 'thinking_delta') io.emit({ type: 'thinking-delta', delta: delta.delta });
		} else if (event.type === 'tool_execution_start') {
			const args = (event.args ?? {}) as Record<string, unknown>;
			if (typeof args.path === 'string') paths.set(event.toolCallId, path.resolve(run.cwd, args.path));
			if (event.toolName === 'bash')
				io.emit({ type: 'command-start', commandId: event.toolCallId, command: String(args.command ?? '') });
			else io.emit({ type: 'tool-start', toolCallId: event.toolCallId, toolName: event.toolName });
		} else if (event.type === 'tool_execution_end') {
			if (event.toolName === 'bash') {
				const content = (event.result as { content?: { type: string; text?: string }[] } | undefined)?.content ?? [];
				const output = content.map((part) => (part.type === 'text' ? (part.text ?? '') : '')).join('');
				if (output) io.emit({ type: 'command-output', commandId: event.toolCallId, delta: output });
				io.emit({
					type: 'command-end',
					commandId: event.toolCallId,
					exitCode: event.isError ? 1 : 0,
					cancelled: false,
					truncated: false,
				});
			} else {
				const changed = (event.toolName === 'edit' || event.toolName === 'write') && !event.isError;
				const file = paths.get(event.toolCallId);
				io.emit({
					type: 'tool-end',
					toolCallId: event.toolCallId,
					toolName: event.toolName,
					isError: event.isError,
					...(changed && file ? { paths: [file] } : {}),
				});
			}
		}
	});
	const command = /^\/(compact|export|fork|tree|share)(?:\s+([\s\S]*))?$/.exec(run.input);
	// Corrections reach Pi while it works; one that comes between its turns waits for the next turn. A command has no next turn, so it takes none.
	let accepting = !command;
	const later: string[] = [];
	const steers = new Set<Promise<unknown>>();
	io.onSteer((text) => {
		if (!accepting) return false;
		if (session.isStreaming) {
			const queued = session.steer(text).catch(() => later.push(text));
			steers.add(queued);
			void queued.finally(() => steers.delete(queued));
		} else later.push(text);
		return true;
	});
	io.signal.addEventListener('abort', () => void session.abort().catch(() => undefined), { once: true });
	try {
		if (command) {
			// What is said while a command waits for an answer starts the next turn.
			accepting = false;
			// Sharing sends the whole session off this computer, so it asks as a command does, and is refused where nothing may change and
			// nobody would be asked.
			const shares =
				command[1] !== 'share' ||
				(!run.readOnly &&
					!(run.plan && run.fullAccess) &&
					(await io.approve('share', { command: 'gh gist create --public=false session.html', reason: phrase('piShareCommand') })));
			const done = shares ? await act(session, sessionManager, command[1], command[2]?.trim() ?? '', run.cwd) : phrase('piShareDeclined');
			io.emit({ type: 'text-delta', delta: done });
			return done;
		}
		await session.prompt(run.input, { images: run.files?.map((file) => ({ type: 'image', data: file.base64, mimeType: file.mimeType })) });
		// A correction that came as the turn ended is still waiting; it starts the next turn.
		while (!io.signal.aborted) {
			await Promise.all(steers);
			if (steers.size) continue;
			const { steering, followUp } = session.clearQueue();
			const next = [...steering, ...followUp, ...later.splice(0)];
			if (!next.length) break;
			await session.prompt(next.join('\n\n'));
		}
		accepting = false;
		if (io.signal.aborted) throw new Error(phrase('harnessCancelled', { name: 'Pi' }));
		const last = session.messages.at(-1);
		if (last?.role === 'assistant' && last.stopReason === 'error') throw new Error(last.errorMessage ?? phrase('agentRunFailed', { name: 'Pi' }));
		return session.getLastAssistantText() ?? '';
	} finally {
		// The session's running totals; the cost is Pi's own estimate from its price list.
		const { tokens, cost } = session.getSessionStats();
		io.emit({
			type: 'usage',
			inputTokens: tokens.input + tokens.cacheRead + tokens.cacheWrite,
			outputTokens: tokens.output,
			cachedTokens: tokens.cacheRead,
			...(cost > 0 ? { cost } : {}),
		});
		session.dispose();
		await runtime.settleCredentialWrites();
	}
};

// Pi names each session file after its start time and id.
const deleteSession: AgentModule['deleteSession'] = async (home, id) => {
	const folder = path.join(home, 'sessions');
	for (const file of await readdir(folder).catch(() => []))
		if (file.endsWith(`_${id}.jsonl`)) await rm(path.join(folder, file), { force: true });
};

// Pi's commands that Kucedr carries out; the others belong to its own app.
const commands: AgentModule['commands'] = async () => [
	{ name: 'compact', description: phrase('piCompactCommand'), hint: phrase('piCompactHint') },
	{ name: 'export', description: phrase('piExportCommand'), hint: '[html | jsonl]' },
	{ name: 'fork', description: phrase('piForkCommand'), hint: phrase('piForkHint') },
	{ name: 'tree', description: phrase('piTreeCommand'), hint: phrase('piTreeHint') },
	{ name: 'share', description: phrase('piShareCommand'), hint: '' },
];

// What the model reads where the user left one branch of the session for another.
const LEFT = 'The user left another branch of this conversation to continue from here; what was said there does not apply.';

// The text of a message the user sent, if the entry is one.
const said = (entry: SessionEntry): string | undefined => {
	if (entry.type !== 'message' || entry.message.role !== 'user') return undefined;
	const { content } = entry.message;
	return typeof content === 'string' ? content : content.map((part) => (part.type === 'text' ? part.text : '')).join('');
};

// The last entry of every branch of the session tree.
const leaves = (nodes: readonly SessionTreeNode[]): SessionEntry[] =>
	nodes.flatMap((node) => (node.children.length ? leaves(node.children) : [node.entry]));

// Pi's commands that work on the session rather than go to the model, as its own app has them; each answers in a few lines.
const act = async (session: AgentSession, manager: SessionManager, name: string, arg: string, cwd: string): Promise<string> => {
	if (name === 'compact') {
		const { tokensBefore, estimatedTokensAfter } = await session.compact(arg || undefined);
		return estimatedTokensAfter
			? phrase('piCompactedTo', { before: tokensBefore, after: estimatedTokensAfter })
			: phrase('piCompacted', { before: tokensBefore });
	}
	if (name === 'export') {
		const file = path.join(cwd, `pi-session-${session.sessionId}.${arg === 'jsonl' ? 'jsonl' : 'html'}`);
		return phrase('piExported', { file: arg === 'jsonl' ? session.exportToJsonl(file) : await session.exportToHtml(file) });
	}
	if (name === 'share') {
		// As Pi's /share does without a Radius sign-in: the HTML export as a secret gist, with Pi's viewer for it.
		const folder = await mkdtemp(path.join(tmpdir(), 'pi-share-'));
		try {
			const file = await session.exportToHtml(path.join(folder, 'session.html'));
			const { stdout } = await promisify(execFile)('gh', ['gist', 'create', '--public=false', file]).catch((error: { stderr?: string; message: string }) => {
				throw new Error(phrase('piGistFailed', { error: error.stderr?.trim() || error.message }));
			});
			const gist = stdout.trim();
			return phrase('piShared', { gist, url: `https://pi.dev/session/#${gist.split('/').pop()}` });
		} finally {
			await rm(folder, { recursive: true, force: true });
		}
	}
	if (name === 'fork') {
		const messages = session.getUserMessagesForForking();
		if (!messages.length) return phrase('piForkNone');
		if (!arg) return phrase('piForkList', { list: messages.map((message, index) => `${index + 1}. ${message.text.slice(0, 100)}`).join('\n') });
		const target = messages[Number(arg) - 1];
		if (!target) throw new Error(phrase('piForkMissing', { number: arg }));
		// Written to the session file as a branch point, since the next turn opens the session afresh.
		manager.branchWithSummary(manager.getEntry(target.entryId)?.parentId ?? null, LEFT);
		return phrase('piForked', { number: arg, text: target.text.slice(0, 100) });
	}
	const branches = leaves(manager.getTree());
	const current = manager.getLeafId();
	// A branch is named after the last message the user sent on it.
	const named = branches.map((leaf) => manager.getBranch(leaf.id).map(said).filter(Boolean).at(-1) ?? phrase('piNoMessage'));
	if (!arg)
		return phrase('piTreeList', {
			list: branches
				.map((leaf, index) => `${index + 1}. ${leaf.id === current ? phrase('piCurrent', { branch: named[index].slice(0, 100) }) : named[index].slice(0, 100)}`)
				.join('\n'),
		});
	const target = branches[Number(arg) - 1];
	if (!target) throw new Error(phrase('piTreeMissing', { number: arg }));
	if (target.id !== current) manager.branchWithSummary(target.id, LEFT);
	return phrase('piTreeSwitched', { number: arg, text: named[Number(arg) - 1].slice(0, 100) });
};

export default { run: runPi, login, logout, catalog, commands, deleteSession } satisfies AgentModule;
