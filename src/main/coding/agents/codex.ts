import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import type { AgentModule, HostIO, SdkAdapter } from '../host/protocol';
import { unpacked } from '../host/unpacked';
import { rpc, type Params, type Rpc } from './rpc';

const CHATGPT = 'ChatGPT account';
const API_KEY = 'OpenAI API key';
// Codex's reasoning levels from least to most; Kucedr's effort maps onto the nearest one a model has.
const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

type Model = {
	readonly model: string;
	readonly displayName: string;
	readonly hidden: boolean;
	readonly supportedReasoningEfforts: readonly { readonly reasoningEffort: string }[];
};

// The bundled codex program, outside the asar archive once packaged, with its sign-in under Kucedr's
// data and the helpers it expects on PATH.
const program = async (home: string): Promise<{ executable: string; env: Record<string, string> }> => {
	const vendor = path.join(
		path.dirname(createRequire(import.meta.url).resolve(`@openai/codex-${process.platform}-${process.arch}/package.json`)),
		'vendor'
	);
	const [triple] = await readdir(vendor);
	const root = unpacked(path.join(vendor, triple));
	const codexHome = path.join(home, 'codex');
	await mkdir(codexHome, { recursive: true });
	const env = Object.fromEntries(
		Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
	return {
		executable: path.join(root, 'bin', process.platform === 'win32' ? 'codex.exe' : 'codex'),
		env: {
			...env,
			CODEX_HOME: codexHome,
			PATH: [path.join(root, 'codex-path'), env.PATH].filter(Boolean).join(path.delimiter),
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
	if (!response.approved || !answer) throw new Error('Sign-in cancelled.');
	return answer;
};

// Signs Codex in with a ChatGPT account, through a code entered on OpenAI's site, or with an OpenAI
// API key. Codex keeps either in its auth.json under Kucedr's data.
const login: AgentModule['login'] = async (home, _apiKey, io) => {
	const way = await ask(io, 'Sign in to Codex with', [CHATGPT, API_KEY]);
	if (way === API_KEY) {
		const key = await ask(io, 'Paste your OpenAI API key.');
		const { code, output } = await cli(home, ['login', '--with-api-key'], { signal: io.signal, input: key });
		if (code !== 0) throw new Error(output.trim() || 'Codex could not save the API key.');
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
	if (code !== 0) throw new Error(output.trim().split('\n').at(-1) || 'Codex sign-in failed.');
	return { configured: true, type: 'oauth', source: 'chatgpt' };
};

const logout: AgentModule['logout'] = async (home) => {
	await cli(home, ['logout']);
};

// Codex's app server, the protocol its own apps use: approvals, steering and interrupts go through it.
const server = async (home: string, cwd: string): Promise<Rpc> => {
	const { executable, env } = await program(home);
	const connection = rpc(
		executable,
		['app-server', '-c', 'analytics.enabled=false', '-c', 'feedback.enabled=false', '-c', 'check_for_update_on_startup=false'],
		{ cwd, env, name: 'Codex' }
	);
	await connection.request('initialize', { clientInfo: { name: 'kucedr', title: 'Kucedr', version: '1.0.0' }, capabilities: null });
	connection.notify('initialized');
	return connection;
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
			accounts: [{ id: 'codex', name: apiKey ? API_KEY : CHATGPT }],
			models: (await models(connection).catch(() => []))
				.filter((model) => !model.hidden)
				.map((model) => ({
					id: model.model,
					name: model.displayName,
					reasoning: model.supportedReasoningEfforts.length > 0,
					contextWindow: 0,
				})),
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

// Codex runs with its ChatGPT or API key sign-in and keeps its threads under Kucedr's data. Codex
// asks nobody before a change: it works inside its sandbox, which a read-only session limits to reading
// and a full-access session lifts.
const runCodex: SdkAdapter = async (run, io) => {
	const { executable, env } = await program(run.home);
	const codex = new Codex({ codexPathOverride: executable, env });
	const options = {
		workingDirectory: run.cwd,
		skipGitRepoCheck: true,
		sandboxMode: run.readOnly
			? ('read-only' as const)
			: run.fullAccess
				? ('danger-full-access' as const)
				: ('workspace-write' as const),
		approvalPolicy: 'never' as const,
		...(run.modelId ? { model: run.modelId } : {}),
		modelReasoningEffort: run.thinking === 'off' ? ('minimal' as const) : run.thinking,
	};
	const thread = run.sessionId ? codex.resumeThread(run.sessionId, options) : codex.startThread(options);
	const { events } = await thread.runStreamed(run.input, { signal: io.signal });
	let output = '';
	const start = (item: ThreadItem): void => {
		if (item.type === 'command_execution') io.emit({ type: 'command-start', commandId: item.id, command: item.command });
		else if (item.type === 'mcp_tool_call') io.emit({ type: 'tool-start', toolCallId: item.id, toolName: item.tool });
		else if (item.type === 'web_search') io.emit({ type: 'tool-start', toolCallId: item.id, toolName: 'web_search' });
	};
	for await (const event of events) {
		if (event.type === 'thread.started') io.saveSession(event.thread_id);
		else if (event.type === 'item.started') start(event.item);
		else if (event.type === 'item.completed') {
			const { item } = event;
			if (item.type === 'agent_message') {
				output = item.text;
				io.emit({ type: 'text-delta', delta: item.text });
			} else if (item.type === 'reasoning') io.emit({ type: 'thinking-delta', delta: item.text });
			else if (item.type === 'command_execution')
				io.emit({
					type: 'command-end',
					commandId: item.id,
					exitCode: item.exit_code ?? (item.status === 'failed' ? 1 : 0),
					cancelled: false,
					truncated: false,
				});
			else if (item.type === 'file_change') {
				io.emit({ type: 'tool-start', toolCallId: item.id, toolName: 'apply_patch' });
				io.emit({
					type: 'tool-end',
					toolCallId: item.id,
					toolName: 'apply_patch',
					isError: item.status === 'failed',
					...(item.status === 'completed' ? { paths: item.changes.map((change) => path.resolve(run.cwd, change.path)) } : {}),
				});
			} else if (item.type === 'mcp_tool_call' || item.type === 'web_search')
				io.emit({
					type: 'tool-end',
					toolCallId: item.id,
					toolName: item.type === 'mcp_tool_call' ? item.tool : 'web_search',
					isError: item.type === 'mcp_tool_call' && item.status === 'failed',
				});
		} else if (event.type === 'turn.failed') throw new Error(event.error.message);
	}
	if (io.signal.aborted) throw new Error('Codex run cancelled.');
	return output;
};

export default { run: runCodex, login, logout, catalog } satisfies AgentModule;
