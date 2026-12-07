import { spawn } from 'node:child_process';
import { Readable, Writable } from 'node:stream';
import {
	client,
	methods,
	ndJsonStream,
	PROTOCOL_VERSION,
	RequestError,
	type ClientConnection,
	type RequestPermissionRequest,
	type RequestPermissionResponse,
	type SessionUpdate,
} from '@agentclientprotocol/sdk';
import { terminateProcessTree } from '../../agent/execution/terminate';
import type { AgentModule, SdkAdapter } from '../host/protocol';

const SETUP = 'Set up Hermes with `hermes acp --setup` in a terminal, then try again.';

interface Handlers {
	readonly update?: (update: SessionUpdate) => void;
	readonly permission?: (request: RequestPermissionRequest) => Promise<RequestPermissionResponse>;
}

interface Open {
	readonly connection: ClientConnection;
	readonly failure: () => Error | undefined;
	readonly close: () => void;
}

// Starts the user's own `hermes acp` and speaks the Agent Client Protocol with it over stdio.
const open = (handlers: Handlers, cwd?: string): Open => {
	const child = spawn('hermes', ['acp'], {
		...(cwd ? { cwd } : {}),
		stdio: 'pipe',
		detached: process.platform !== 'win32',
		windowsHide: true,
	});
	let stderr = '';
	let failure: Error | undefined;
	child.stderr.on('data', (data: Buffer) => (stderr = (stderr + data.toString()).slice(-4000)));
	child.on('error', (error: NodeJS.ErrnoException) => {
		failure =
			error.code === 'ENOENT'
				? new Error('Hermes Agent is not installed. Install it from hermesagent.com, then run `hermes acp --check`.')
				: error;
	});
	child.on('exit', (code) => {
		failure ??= new Error(`Hermes exited (${code ?? 'signal'}). ${stderr.trim()}`.trim());
	});
	let acp = client({ name: 'kucedr' });
	if (handlers.update) {
		const update = handlers.update;
		acp = acp.onNotification(methods.client.session.update, ({ params }) => update(params.update));
	}
	if (handlers.permission) {
		const permission = handlers.permission;
		acp = acp.onRequest(methods.client.session.requestPermission, ({ params }) => permission(params));
	}
	const connection = acp.connect(
		ndJsonStream(
			Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
			Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>
		)
	);
	return {
		connection,
		failure: () => failure,
		close: () => {
			connection.close();
			if (child.exitCode === null) terminateProcessTree(child);
		},
	};
};

const initialize = (opened: Open) =>
	opened.connection.agent.request(methods.agent.initialize, {
		protocolVersion: PROTOCOL_VERSION,
		clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
		clientInfo: { name: 'kucedr', title: 'Kucedr', version: '1.0.0' },
	});

const explain = (error: unknown, opened: Open): Error => {
	if (error instanceof RequestError && error.code === -32000) return new Error(`Hermes needs a model provider. ${SETUP}`);
	return opened.failure() ?? (error instanceof Error ? error : new Error(String(error)));
};

// Hermes runs with the model and provider set up in its own config, and asks Kucedr before each
// file edit and each command it rates dangerous. A read-only session declines all of them.
const runHermes: SdkAdapter = async (run, io) => {
	io.signal.throwIfAborted();
	const tools = new Map<string, { kind?: string | null; title: string; paths: Set<string> }>();
	let output = '';
	let loading = false;
	const update = (value: SessionUpdate): void => {
		if (loading) return;
		if (value.sessionUpdate === 'agent_message_chunk' && value.content.type === 'text') {
			output += value.content.text;
			io.emit({ type: 'text-delta', delta: value.content.text });
		} else if (value.sessionUpdate === 'agent_thought_chunk' && value.content.type === 'text') {
			io.emit({ type: 'thinking-delta', delta: value.content.text });
		} else if (value.sessionUpdate === 'tool_call' || value.sessionUpdate === 'tool_call_update') {
			let tool = tools.get(value.toolCallId);
			if (!tool) {
				tool = { kind: value.kind, title: value.title ?? value.kind ?? 'tool', paths: new Set() };
				tools.set(value.toolCallId, tool);
				if (tool.kind === 'execute') io.emit({ type: 'command-start', commandId: value.toolCallId, command: tool.title });
				else io.emit({ type: 'tool-start', toolCallId: value.toolCallId, toolName: tool.title });
			}
			if (value.title) tool.title = value.title;
			if (value.kind) tool.kind = value.kind;
			if (tool.kind === 'edit' || tool.kind === 'delete' || tool.kind === 'move') {
				for (const item of value.content ?? []) if (item.type === 'diff') tool.paths.add(item.path);
				for (const location of value.locations ?? []) tool.paths.add(location.path);
			}
			if (value.status !== 'completed' && value.status !== 'failed') return;
			const failed = value.status === 'failed';
			if (tool.kind === 'execute')
				io.emit({ type: 'command-end', commandId: value.toolCallId, exitCode: failed ? 1 : 0, cancelled: false, truncated: false });
			else
				io.emit({
					type: 'tool-end',
					toolCallId: value.toolCallId,
					toolName: tool.title,
					isError: failed,
					...(tool.paths.size && !failed ? { paths: [...tool.paths] } : {}),
				});
		}
	};
	const permission = async (request: RequestPermissionRequest): Promise<RequestPermissionResponse> => {
		const pick = (...kinds: string[]) => request.options.find((option) => kinds.includes(option.kind));
		const approved =
			!run.readOnly &&
			(await io.approve(request.toolCall.kind ?? 'tool', {
				command: request.toolCall.title ?? request.toolCall.kind ?? 'tool',
			}));
		if (io.signal.aborted) return { outcome: { outcome: 'cancelled' } };
		const option = approved ? pick('allow_once') : pick('reject_once', 'reject_always');
		return option ? { outcome: { outcome: 'selected', optionId: option.optionId } } : { outcome: { outcome: 'cancelled' } };
	};
	const opened = open({ update, permission }, run.cwd);
	const agent = opened.connection.agent;
	let sessionId = run.sessionId;
	const abort = (): void => {
		if (sessionId) void agent.notify(methods.agent.session.cancel, { sessionId }).catch(() => undefined);
		setTimeout(opened.close, 2000).unref();
	};
	io.signal.addEventListener('abort', abort, { once: true });
	try {
		const initialized = await initialize(opened);
		if (sessionId && initialized.agentCapabilities?.loadSession) {
			loading = true;
			await agent.request(methods.agent.session.load, { sessionId, cwd: run.cwd, mcpServers: [] });
			loading = false;
		} else {
			sessionId = (await agent.request(methods.agent.session.new, { cwd: run.cwd, mcpServers: [] })).sessionId;
		}
		io.saveSession(sessionId);
		io.signal.throwIfAborted();
		const result = await agent.request(methods.agent.session.prompt, {
			sessionId,
			prompt: [{ type: 'text', text: run.input }],
		});
		if (result.stopReason === 'cancelled' || io.signal.aborted) throw new Error('Hermes run cancelled.');
		if (result.stopReason === 'refusal') throw new Error('Hermes refused the request.');
		return output;
	} catch (error) {
		throw explain(error, opened);
	} finally {
		io.signal.removeEventListener('abort', abort);
		opened.close();
	}
};

// Hermes offers its configured provider as an auth method only once it has one.
const check: AgentModule['check'] = async () => {
	const opened = open({});
	try {
		const { authMethods } = await initialize(opened);
		if (!authMethods?.some((method) => !('type' in method) || method.type !== 'terminal'))
			throw new Error(`Hermes has no model provider yet. ${SETUP}`);
	} catch (error) {
		throw explain(error, opened);
	} finally {
		opened.close();
	}
};

export default { run: runHermes, check } satisfies AgentModule;
