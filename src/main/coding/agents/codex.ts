import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { CODING_THINKING_LEVELS, type CodingThinkingLevel } from '../../../shared/coding_types';
import { TOOLS_SERVER } from '../../../shared/hook';
import type { AgentModule, HostIO, HostRun, SdkAdapter } from '../host/protocol';
import { realPath } from '../../shared/real_path';
import { repository } from '../repository';
import { mountSkills } from '../skills/mount';
import { hidden } from './hidden';
import { installed } from './installed';
import { rpc, type Params, type Rpc } from './rpc';
import { phrase } from '../../phrase';

const chatgpt = (): string => phrase('agentAccount', { name: 'ChatGPT' });
const apiKeyName = (): string => phrase('agentKeyOf', { name: 'OpenAI' });
// Codex's reasoning levels from least to most; Kucedr's effort maps onto the nearest one a model has.
const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

// The service tier Codex calls Fast.
const FAST = 'priority';
const GUIDES = ['AGENTS.override.md', 'AGENTS.md'];
const GUIDE_LIMIT = 32 * 1024;

type Model = {
	readonly model: string;
	readonly displayName: string;
	readonly hidden: boolean;
	readonly isDefault?: boolean;
	readonly supportedReasoningEfforts: readonly { readonly reasoningEffort: string }[];
	readonly serviceTiers?: readonly { readonly id: string }[];
};

// The installed codex program, with its sign-in under Kucedr's data. Its own folder goes first on PATH,
// since an npm install is a Node script and nvm keeps node beside it.
const program = async (home: string): Promise<{ executable: string; env: Record<string, string> }> => {
	const executable = installed('codex');
	const codexHome = path.join(home, 'codex');
	await mkdir(codexHome, { recursive: true });
	const env = Object.fromEntries(
		Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
	return {
		executable,
		env: {
			...env,
			CODEX_HOME: codexHome,
			PATH: [path.dirname(executable), env.PATH].filter(Boolean).join(path.delimiter),
		},
	};
};

// Runs one codex command, such as `login status`, and hands its plain-text output to `watch` as it grows.
const cli = async (
	home: string,
	args: string[],
	options: { signal?: AbortSignal; input?: string; watch?: (output: string) => void } = {}
): Promise<{ code: number | null; output: string }> => {
	const { executable, env } = await program(home);
	return new Promise((resolve, reject) => {
		const child = spawn(executable, args, { env, windowsHide: true, ...(options.signal ? { signal: options.signal } : {}) });
		let output = '';
		const read = (data: Buffer): void => {
			output += stripVTControlCharacters(data.toString());
			options.watch?.(output);
		};
		child.stdout.on('data', read);
		child.stderr.on('data', read);
		child.on('error', reject);
		child.on('close', (code) => resolve({ code, output }));
		child.stdin.on('error', () => undefined);
		child.stdin.end(options.input ?? '');
	});
};

const ask = async (io: HostIO, question: string, options?: string[]): Promise<string> => {
	const response = await io.ask({
		toolName: 'login',
		input: question,
		kind: 'input',
		questions: [{ id: 'answer', question, ...(options ? { options } : { secret: true, provider: 'openai' }) }],
	});
	const answer = response.answers?.answer;
	if (!response.approved || !answer) throw new Error(phrase('agentSignInCancelled'));
	return answer;
};

// Signs Codex in with a ChatGPT account, through a code entered on OpenAI's site, or with an OpenAI
// API key. Codex keeps either in its auth.json under Kucedr's data.
const login: AgentModule['login'] = async (home, _apiKey, io) => {
	const way = await ask(io, phrase('agentSignInWith', { name: 'Codex' }), [chatgpt(), apiKeyName()]);
	if (way === apiKeyName()) {
		const key = await ask(io, phrase('agentPasteKey', { name: 'OpenAI' }));
		const { code, output } = await cli(home, ['login', '--with-api-key'], { signal: io.signal, input: key });
		if (code !== 0) throw new Error(output.trim() || phrase('codexKeyNotSaved'));
		return { configured: true, type: 'api_key', source: 'openai' };
	}
	let shown = false;
	const { code, output } = await cli(home, ['login', '--device-auth'], {
		signal: io.signal,
		watch: (text) => {
			const url = text.match(/https:\/\/\S+/)?.[0];
			const userCode = text.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4,}\b/)?.[0];
			if (shown || !url || !userCode) return;
			shown = true;
			io.auth({ type: 'device-code', userCode, verificationUri: url, expiresInSeconds: 900 });
		},
	});
	if (code !== 0) throw new Error(output.trim().split('\n').at(-1) || phrase('agentSignInFailed', { name: 'Codex' }));
	return { configured: true, type: 'oauth', source: 'chatgpt' };
};

const logout: AgentModule['logout'] = async (home) => {
	const { code, output } = await cli(home, ['logout']);
	if (code !== 0) throw new Error(output.trim() || phrase('codexNotSignedOut'));
};

// Codex's app server, the protocol its own apps use: approvals, steering and interrupts go through it.
const server = async (home: string, cwd: string, args: readonly string[] = []): Promise<Rpc> => {
	const { executable, env } = await program(home);
	const connection = rpc(
		executable,
		['app-server', '-c', 'analytics.enabled=false', '-c', 'feedback.enabled=false', '-c', 'check_for_update_on_startup=false', ...args],
		{ cwd, env, name: 'Codex' }
	);
	// The experimental API carries the granular approval policy.
	await connection.request('initialize', {
		clientInfo: { name: 'kucedr', title: 'Kucedr', version: __APP_VERSION__ },
		capabilities: { experimentalApi: true, requestAttestation: false },
	});
	connection.notify('initialized');
	return connection;
};

const closing = (run: HostRun, still: boolean): string[] => {
	const files = [...run.hidden, ...(run.excluded ?? []), path.join(run.home, 'codex', 'auth.json')].map((file) => `${JSON.stringify(realPath(file))}="deny"`);
	return [
		'default_permissions="kucedr"',
		`permissions.kucedr.extends="${still ? ':read-only' : ':workspace'}"`,
		`permissions.kucedr.filesystem={${[...new Set(files)].join(',')}}`,
	].flatMap((setting) => ['-c', setting]);
};

// On Windows only some of Codex's sandboxes close files to commands; with the others it refuses to run any command.
const enforced = async (connection: Rpc, cwd: string): Promise<boolean> => {
	try {
		const { status } = await connection.request<{ status: string }>('windowsSandbox/readiness');
		if (status !== 'ready') return false;
		const { exitCode } = await connection.request<{ exitCode: number }>('command/exec', {
			command: ['cmd.exe', '/d', '/c', 'exit', '0'],
			cwd,
			permissionProfile: 'kucedr',
			timeoutMs: 10_000,
		});
		return exitCode === 0;
	} catch {
		return false;
	}
};

const models = async (connection: Rpc): Promise<Model[]> => {
	const all: Model[] = [];
	let cursor: string | null = null;
	do {
		const page: { data: Model[]; nextCursor: string | null } = await connection.request('model/list', { cursor, limit: 100 });
		all.push(...page.data);
		cursor = page.nextCursor;
	} while (cursor);
	return all;
};

// The requested effort when the model has it, otherwise the nearest level it has.
const effort = (wanted: string, supported: readonly string[]): string =>
	!supported.length || supported.includes(wanted)
		? wanted
		: [...supported].sort(
				(a, b) =>
					Math.abs(EFFORTS.indexOf(a) - EFFORTS.indexOf(wanted)) - Math.abs(EFFORTS.indexOf(b) - EFFORTS.indexOf(wanted))
			)[0];

// The account Codex is signed in with and the models it offers.
const catalog: AgentModule['catalog'] = async (home) => {
	const connection = await server(home, home);
	try {
		const { account } = await connection.request<{ account: { type: string } | null }>('account/read', {});
		if (!account) return { models: [] };
		const apiKey = account.type === 'apiKey';
		return {
			account: apiKey ? 'api_key' : 'oauth',
			accounts: [{ id: 'codex', name: apiKey ? apiKeyName() : chatgpt() }],
			models: (await models(connection).catch(() => []))
				.filter((model) => !model.hidden)
				.map((model) => {
					const efforts = model.supportedReasoningEfforts.map((item) => item.reasoningEffort);
					// Ultra is not a level of its own in Kucedr but a mode: the model's most effort, spread over many agents.
					const levels = efforts
						.map((level) => (level === 'none' ? 'off' : level))
						.filter((level): level is CodingThinkingLevel => (CODING_THINKING_LEVELS as readonly string[]).includes(level));
					return {
						id: model.model,
						name: model.displayName,
						reasoning: efforts.length > 0,
						contextWindow: 0,
						...(levels.length ? { thinkingLevels: levels } : {}),
						...(model.serviceTiers?.some((tier) => tier.id === FAST) ? { fast: true } : {}),
						...(efforts.includes('ultra') ? { ultra: true } : {}),
					};
				}),
		};
	} finally {
		connection.close();
	}
};

const deleteSession: AgentModule['deleteSession'] = async (home, id) => {
	const connection = await server(home, home);
	try {
		await connection.request('thread/delete', { threadId: id });
	} finally {
		connection.close();
	}
};

const dropGoal = async (home: string, id: string): Promise<void> => {
	const connection = await server(home, home);
	try {
		await connection.request('thread/goal/clear', { threadId: id });
	} finally {
		connection.close();
	}
};

type Access = {
	readonly network?: { readonly enabled?: boolean | null } | null;
	readonly fileSystem?: {
		readonly read?: readonly string[] | null;
		readonly write?: readonly string[] | null;
		readonly entries?: readonly { readonly access: string; readonly path: { readonly path?: string; readonly pattern?: string; readonly value?: unknown } }[] | null;
	} | null;
};

// What a request asks for beyond Codex's sandbox, in words for its approval card. Older versions list the places as read and write,
// newer ones as entries.
const asks = ({ network, fileSystem }: Access): string[] => {
	const places = (access: 'read' | 'write'): string => {
		const entries = (fileSystem?.entries ?? []).filter((entry) => entry.access === access);
		return [...new Set([...(fileSystem?.[access] ?? []), ...entries.map(({ path: place }) => place.path ?? place.pattern ?? JSON.stringify(place.value ?? place))])].join(', ');
	};
	return [
		network?.enabled ? phrase('agentNetwork') : '',
		places('write') && phrase('agentWrite', { paths: places('write') }),
		places('read') && phrase('agentRead', { paths: places('read') }),
	].filter(Boolean);
};

const projectFolders = (cwd: string): string[] => {
	const root = repository(cwd) ?? cwd;
	const folders = [cwd];
	while (folders[0] !== root) folders.unshift(path.dirname(folders[0]));
	return folders;
};

const trustKey = (folder: string): string =>
	process.platform === 'win32' ? folder.replace(/[A-Z]/g, (letter) => letter.toLowerCase()) : folder;

const guides = async (run: HostRun, folders: readonly string[]): Promise<string> => {
	const parts: string[] = [];
	let room = GUIDE_LIMIT;
	for (const folder of folders)
		for (const file of GUIDES.map((name) => path.join(folder, name))) {
			const data = hidden(run, file) ? undefined : await readFile(file).catch(() => undefined);
			if (!data) continue;
			const text = data.subarray(0, room).toString().trim();
			room -= Math.min(room, data.length);
			if (text) parts.push(`Contents of ${file} (project instructions, checked into the codebase):\n\n${text}`);
			break;
		}
	return parts.join('\n\n');
};

// Codex runs with its ChatGPT or API key sign-in and keeps its threads under Kucedr's data. It works
// inside its sandbox and asks Kucedr before it needs more, such as the network or a write outside the
// folder; a read-only session never asks and cannot write, a full-access session lifts the sandbox.
const runCodex: SdkAdapter = async (run, io) => {
	// Codex finds Kucedr's skills in its own skills folder, under its home.
	await mountSkills('codex', run.home, run.skills ?? []);
	const folders = projectFolders(run.cwd);
	const guide = await guides(run, folders);
	const starts = !run.sessionId && /^\/goal(?:\s|$)/.test(run.input);
	const instructions = [starts && guide, run.system].filter(Boolean).join('\n\n');
	const still = run.readOnly || run.plan === true;
	const full = run.fullAccess && !still;
	const connection = await server(run.home, run.cwd, full ? [] : closing(run, still));
	const cancelled = (): Error => new Error(phrase('harnessCancelled', { name: 'Codex' }));
	let finish!: () => void;
	let fail!: (error: Error) => void;
	// Once the run ends it takes no more corrections; the chat agent's next one starts a new turn.
	let closed = false;
	const done = new Promise<void>((resolve, reject) => {
		finish = () => {
			closed = true;
			resolve();
		};
		fail = (error) => {
			closed = true;
			reject(error);
		};
	});
	void done.catch(() => undefined);
	let threadId = '';
	let turnId: string | undefined;
	// The thread has a goal it works toward: Codex starts its next turn by itself until the goal is met.
	let goal = false;
	const abort = (): void => {
		// A goal left behind would start turns again the next time the thread is opened.
		const dropped = goal ? connection.request('thread/goal/clear', { threadId }).catch(() => undefined) : Promise.resolve();
		if (!turnId) return void dropped.then(() => fail(cancelled()));
		void connection.request('turn/interrupt', { threadId, turnId }).catch(() => undefined);
		setTimeout(() => fail(cancelled()), 2000).unref();
	};
	io.signal.addEventListener('abort', abort, { once: true });
	try {
		const known = await models(connection).catch(() => []);
		const named = run.modelId ?? (run.defaultModel ? known.find((item) => item.isDefault)?.model : undefined);
		const closes = !full && (process.platform !== 'win32' || (await enforced(connection, run.cwd)));
		const options = {
			cwd: run.cwd,
			...(named ? { model: named } : {}),
			// Codex asks for one command at a time to use the network or to write elsewhere only with on-request. Where it cannot
			// close files to its commands, a command the sandbox refuses comes back as a request, which a read-only or planning session declines.
			...(full
				? { approvalPolicy: 'never', sandbox: 'danger-full-access' }
				: closes
					? { approvalPolicy: 'on-request' }
					: {
							approvalPolicy: {
								granular: {
									sandbox_approval: true,
									rules: !still,
									skill_approval: false,
									request_permissions: !still,
									mcp_elicitations: false,
								},
							},
							sandbox: still ? 'read-only' : 'workspace-write',
						}),
			approvalsReviewer: 'user',
			...(instructions ? { developerInstructions: instructions } : {}),
			config: {
				projects: Object.fromEntries(folders.map((folder) => [trustKey(folder), { trust_level: 'untrusted' }])),
				...(closes
					? {
							'features.exec_permission_approvals': true,
							suppress_unstable_features_warning: true,
						}
					: {}),
				...(run.tools
					? {
							[`mcp_servers.${TOOLS_SERVER}`]: {
								url: run.tools.url,
								http_headers: { Authorization: `Bearer ${run.tools.token}` },
								default_tools_approval_mode: 'approve',
								tool_timeout_sec: 600,
							},
							// Codex's models find a server's tools only when they search for them, unless it is named here.
							'features.code_mode.direct_only_tool_namespaces': [`mcp__${TOOLS_SERVER}`],
						}
					: {}),
			},
		};
		const opened = await connection.request<{ thread: { id: string }; model: string }>(
			run.sessionId ? 'thread/resume' : 'thread/start',
			run.sessionId ? { threadId: run.sessionId, ...options } : options
		);
		threadId = opened.thread.id;
		// A new thread is written to disk with its first turn; until then it cannot be resumed.
		let saved = Boolean(run.sessionId);
		const model = known.find((item) => item.model === opened.model);
		const supported = model?.supportedReasoningEfforts.map((item) => item.reasoningEffort) ?? [];
		const level =
			run.ultra && supported.includes('ultra')
				? 'ultra'
				: effort(
						run.thinking === 'off' ? 'none' : run.thinking,
						supported.filter((item) => item !== 'ultra')
					);
		// For every turn of the thread from here on, those Codex starts by itself for a goal included.
		await connection.request('thread/settings/update', {
			threadId,
			effort: level,
			serviceTier: run.fast && model?.serviceTiers?.some((tier) => tier.id === FAST) ? FAST : null,
			collaborationMode: { mode: run.plan ? 'plan' : 'default', settings: { model: opened.model, reasoning_effort: level, developer_instructions: null } },
		});
		io.signal.throwIfAborted();

		let output = '';
		let spoken = false;
		let active = false;
		let steering = 0;
		const queued: string[] = [];
		const streamed = new Set<string>();
		const changes = new Map<string, string[]>();
		const input = (text: string): Params[] => [{ type: 'text', text, text_elements: [] }];
		// A correction that missed the running turn starts the next one; the run ends when none is left.
		const next = (): void => {
			if (active || steering) return;
			if (queued.length) start(queued.splice(0).join('\n\n'));
			else if (!goal) finish();
		};
		const steer = (text: string): void => {
			steering++;
			void connection
				.request('turn/steer', { threadId, expectedTurnId: turnId, input: input(text) })
				.catch(() => queued.push(text))
				.finally(() => {
					steering--;
					next();
				});
		};
		// Corrections sent while the turn was starting reach it as soon as its id is known.
		const begin = (id: string): void => {
			if (!active || turnId === id) return;
			turnId = id;
			if (!saved) io.saveSession(threadId);
			saved = true;
			for (const text of queued.splice(0)) steer(text);
		};
		// Images go in as data URLs.
		const start = (text: string, files: NonNullable<typeof run.files> = []): void => {
			active = true;
			const images = files.map((file) => ({ type: 'image', url: `data:${file.mimeType};base64,${file.base64}` }));
			void connection
				.request<{ turn: { id: string } }>('turn/start', {
					threadId,
					input: [...input(text), ...images],
					effort: level,
					...(guide ? { additionalContext: { project_instructions: { value: guide, kind: 'application' } } } : {}),
				})
				.then(({ turn }) => begin(turn.id), fail);
		};
		// /goal gives the thread a goal and Codex starts on it; /goal pause, resume and clear act on it and /goal alone tells what it is.
		const aim = /^\/goal(?:\s+([\s\S]*))?$/.exec(run.input);
		const objective = aim?.[1]?.trim() ?? '';
		// Those that only act on the goal or tell it end without a turn, so they take no correction.
		const told = Boolean(aim) && ['', 'clear', 'pause'].includes(objective);
		io.onSteer((text) => {
			if (closed || told) return false;
			if (active && turnId) steer(text);
			else queued.push(text);
			return true;
		});
		const item = (started: boolean, value: Params): void => {
			const id = String(value.id);
			if (value.type === 'agentMessage') {
				if (started && spoken) io.emit({ type: 'text-delta', delta: '\n\n' });
				spoken = true;
				if (started) return;
				output = String(value.text ?? '') || output;
				if (!streamed.has(id) && value.text) io.emit({ type: 'text-delta', delta: output });
			} else if (value.type === 'plan' && !started) {
				// Plan mode's plan comes whole, in an item of its own; its deltas may not add up to it.
				if (spoken) io.emit({ type: 'text-delta', delta: '\n\n' });
				spoken = true;
				output = String(value.text ?? '');
				io.emit({ type: 'text-delta', delta: output });
			} else if (value.type === 'commandExecution') {
				if (started) return io.emit({ type: 'command-start', commandId: id, command: String(value.command ?? '') });
				// Short commands report their output only when they end.
				const aggregated = String(value.aggregatedOutput ?? '');
				if (aggregated && !streamed.has(id)) io.emit({ type: 'command-output', commandId: id, delta: aggregated });
				io.emit({
					type: 'command-end',
					commandId: id,
					...(typeof value.exitCode === 'number' ? { exitCode: value.exitCode } : {}),
					cancelled: value.status === 'declined',
					truncated: false,
				});
			} else if (value.type === 'fileChange') {
				const paths = ((value.changes ?? []) as { path: string }[]).map((change) => path.resolve(run.cwd, change.path));
				if (started) {
					changes.set(id, paths);
					io.emit({ type: 'tool-start', toolCallId: id, toolName: 'apply_patch' });
				} else
					io.emit({
						type: 'tool-end',
						toolCallId: id,
						toolName: 'apply_patch',
						isError: value.status !== 'completed',
						...(value.status === 'completed' ? { paths } : {}),
					});
			} else if (['mcpToolCall', 'dynamicToolCall', 'webSearch', 'imageView', 'imageGeneration'].includes(String(value.type))) {
				const toolName = String(value.tool ?? value.type);
				if (started) io.emit({ type: 'tool-start', toolCallId: id, toolName });
				else io.emit({ type: 'tool-end', toolCallId: id, toolName, isError: value.status === 'failed' || Boolean(value.error) });
			}
		};
		connection.onNotification = (method, params) => {
			if (params.threadId !== threadId) return;
			if (method === 'turn/started') {
				// A goal's next turn starts without a request for it.
				active = true;
				begin(String((params.turn as Params).id));
			} else if (method === 'thread/goal/updated' || method === 'thread/goal/cleared') {
				goal = method === 'thread/goal/updated' && (params.goal as { status: string }).status === 'active';
				next();
			}
			else if (method === 'item/agentMessage/delta') {
				streamed.add(String(params.itemId));
				io.emit({ type: 'text-delta', delta: String(params.delta ?? '') });
			} else if (method === 'item/reasoning/summaryTextDelta')
				io.emit({ type: 'thinking-delta', delta: String(params.delta ?? '') });
			else if (method === 'item/commandExecution/outputDelta') {
				streamed.add(String(params.itemId));
				io.emit({ type: 'command-output', commandId: String(params.itemId), delta: String(params.delta ?? '') });
			}
			else if (method === 'item/started' || method === 'item/completed') item(method === 'item/started', params.item as Params);
			else if (method === 'thread/tokenUsage/updated') {
				// The thread's running totals; Codex reports tokens and no cost.
				const { total } = params.tokenUsage as {
					total: { inputTokens: number; cachedInputTokens: number; outputTokens: number };
				};
				io.emit({
					type: 'usage',
					inputTokens: total.inputTokens,
					outputTokens: total.outputTokens,
					cachedTokens: total.cachedInputTokens,
				});
			}
			else if (method === 'turn/completed') {
				const turn = params.turn as { status: string; error?: { message?: string } | null };
				active = false;
				turnId = undefined;
				if (io.signal.aborted || turn.status === 'interrupted') fail(cancelled());
				else if (turn.status === 'failed') fail(new Error(turn.error?.message ?? phrase('agentRunFailed', { name: 'Codex' })));
				else next();
			}
		};
		connection.onRequest = async (method, params) => {
			if (still && method.endsWith('/requestApproval'))
				return method === 'item/permissions/requestApproval' ? { permissions: {}, scope: 'turn' } : { decision: 'decline' };
			if (method === 'item/commandExecution/requestApproval') {
				const host = (params.networkApprovalContext as { host?: string } | null | undefined)?.host;
				const reason = [
					params.kind === 'writeStdin' && phrase('agentTypes'),
					params.reason,
					...asks((params.additionalPermissions ?? {}) as Access),
					host && `${phrase('agentNetwork')}: ${host}`,
					typeof params.cwd === 'string' && path.resolve(params.cwd) !== run.cwd && phrase('agentFolder', { folder: params.cwd }),
				]
					.filter(Boolean)
					.join(' · ');
				const approved = await io.approve('command', { command: String(params.command ?? ''), ...(reason ? { reason } : {}) });
				return { decision: approved ? 'accept' : 'decline' };
			}
			if (method === 'item/fileChange/requestApproval') {
				const files = (changes.get(String(params.itemId)) ?? []).map((file) => path.relative(run.cwd, file));
				const approved = await io.approve('edit', {
					path: files.join(', ') || String(params.reason ?? phrase('agentFileChange')),
					...(params.grantRoot ? { reason: phrase('agentWrite', { paths: String(params.grantRoot) }) } : {}),
				});
				return { decision: approved ? 'accept' : 'decline' };
			}
			if (method === 'item/permissions/requestApproval') {
				const { network, fileSystem } = (params.permissions ?? {}) as Access;
				const wanted = asks({ network, fileSystem });
				// Only what the card names is granted.
				const approved = wanted.length > 0 && (await io.approve('permissions', { reason: [params.reason, ...wanted].filter(Boolean).join(' · ') }));
				return { permissions: approved ? { ...(network ? { network } : {}), ...(fileSystem ? { fileSystem } : {}) } : {}, scope: 'turn' };
			}
			if (method === 'item/tool/requestUserInput') {
				const questions = (params.questions ?? []) as { id: string; question: string; options?: { label: string }[] | null }[];
				const response = await io.ask({
					toolName: 'request_user_input',
					input: params,
					kind: 'input',
					questions: questions.map((question) => ({
						id: question.id,
						question: question.question,
						...(question.options ? { options: question.options.map((option) => option.label) } : {}),
					})),
				});
				return {
					answers: Object.fromEntries(Object.entries(response.answers ?? {}).map(([id, answer]) => [id, { answers: [answer] }])),
				};
			}
			if (method === 'mcpServer/elicitation/request') return { action: 'decline', content: null, _meta: null };
			throw new Error(`Kucedr does not answer ${method}.`);
		};
		const say = (text: string): void => {
			output = text;
			io.emit({ type: 'text-delta', delta: text });
			finish();
		};
		if (!aim) start(run.input, run.files);
		else if (objective === 'clear') void connection.request('thread/goal/clear', { threadId }).then(() => say(phrase('codexGoalCleared')), fail);
		else if (objective === 'pause')
			void connection.request('thread/goal/set', { threadId, status: 'paused', origin: 'user' }).then(() => say(phrase('codexGoalPaused')), fail);
		else if (objective === 'resume') {
			goal = true;
			void connection.request('thread/goal/set', { threadId, status: 'active', origin: 'user' }).catch(fail);
		}
		else if (!objective)
			void connection
				.request<{ goal: { objective: string; status: string } | null }>('thread/goal/get', { threadId })
				.then(({ goal: current }) => say(current ? phrase('codexGoal', { status: current.status, objective: current.objective }) : phrase('codexNoGoal')), fail);
		else if (run.files?.length) fail(new Error(phrase('codexNoPictures')));
		else {
			goal = true;
			void connection.request('thread/goal/set', { threadId, objective, status: 'active', origin: 'user' }).catch(fail);
		}
		await Promise.race([
			done,
			connection.closed.then((error) => {
				throw io.signal.aborted ? cancelled() : error;
			}),
		]);
		return output;
	} finally {
		io.signal.removeEventListener('abort', abort);
		// Commands the server started end with the turn; once the server exits they could not be found.
		await io.reap();
		connection.close();
		if (goal && io.signal.aborted) await dropGoal(run.home, threadId).catch(() => undefined);
	}
};

// Codex's commands that Kucedr carries out; the others belong to its own app.
const commands: AgentModule['commands'] = async () => [
	{ name: 'goal', description: phrase('codexGoalCommand'), hint: '<objective> | pause | resume | clear' },
];

export default { run: runCodex, login, logout, catalog, commands, deleteSession } satisfies AgentModule;
