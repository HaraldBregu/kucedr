import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { Readable, Writable } from 'node:stream';
import { app } from 'electron';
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
import type { CodingCatalog } from '../../../shared/coding_types';
import { TELEMETRY_OPT_OUTS } from '../../agent/execution/optouts';
import { terminateProcessTree } from '../../agent/execution/terminate';
import { requireUnrestrictedNetwork } from '../../privacy/state';
import type { CodingHarness, HarnessContext, HarnessOptions } from './types';
import { which } from './which';

interface Handlers {
	readonly update?: (update: SessionUpdate) => void;
	readonly permission?: (request: RequestPermissionRequest) => Promise<RequestPermissionResponse>;
}

interface Open {
	readonly connection: ClientConnection;
	readonly failure: () => Error | undefined;
	readonly close: () => void;
}

// Runs a user-installed coding agent over the Agent Client Protocol.
export class AcpHarness implements CodingHarness {
	private readonly children = new Set<ChildProcess>();

	constructor(private readonly options: HarnessOptions) {}

	async run(input: string, context: HarnessContext): Promise<string> {
		context.signal.throwIfAborted();
		const name = this.options.name;
		const tools = new Map<string, { kind?: string | null; title: string; paths: Set<string> }>();
		let output = '';
		let loading = false;
		const update = (value: SessionUpdate): void => {
			if (loading) return;
			if (value.sessionUpdate === 'agent_message_chunk' && value.content.type === 'text') {
				output += value.content.text;
				context.emit({ type: 'text-delta', delta: value.content.text });
			} else if (value.sessionUpdate === 'agent_thought_chunk' && value.content.type === 'text') {
				context.emit({ type: 'thinking-delta', delta: value.content.text });
			} else if (value.sessionUpdate === 'tool_call' || value.sessionUpdate === 'tool_call_update') {
				let tool = tools.get(value.toolCallId);
				if (!tool) {
					tool = { kind: value.kind, title: value.title ?? value.kind ?? 'tool', paths: new Set() };
					tools.set(value.toolCallId, tool);
					if (tool.kind === 'execute')
						context.emit({ type: 'command-start', commandId: value.toolCallId, command: tool.title });
					else context.emit({ type: 'tool-start', toolCallId: value.toolCallId, toolName: tool.title });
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
					context.emit({
						type: 'command-end',
						commandId: value.toolCallId,
						exitCode: failed ? 1 : 0,
						cancelled: false,
						truncated: false,
					});
				else
					context.emit({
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
			let approved = false;
			if (context.settings.toolMode !== 'read-only') {
				try {
					approved = (
						await context.approve({
							toolName: request.toolCall.kind ?? 'tool',
							input: { command: request.toolCall.title ?? request.toolCall.kind ?? 'tool' },
						})
					).approved;
				} catch {
					return { outcome: { outcome: 'cancelled' } };
				}
			}
			const option = approved ? pick('allow_once') : pick('reject_once', 'reject_always');
			return option
				? { outcome: { outcome: 'selected', optionId: option.optionId } }
				: { outcome: { outcome: 'cancelled' } };
		};
		const open = await this.open(context.cwd, { update, permission });
		const agent = open.connection.agent;
		let sessionId = context.nativeSessionId;
		const abort = (): void => {
			if (sessionId)
				void agent.notify(methods.agent.session.cancel, { sessionId }).catch(() => undefined);
			setTimeout(open.close, 2000).unref();
		};
		context.signal.addEventListener('abort', abort, { once: true });
		try {
			const initialized = await this.initialize(open);
			if (sessionId && initialized.agentCapabilities?.loadSession) {
				loading = true;
				await agent.request(methods.agent.session.load, { sessionId, cwd: context.cwd, mcpServers: [] });
				loading = false;
			} else {
				sessionId = (await agent.request(methods.agent.session.new, { cwd: context.cwd, mcpServers: [] }))
					.sessionId;
			}
			await context.saveSession(sessionId);
			context.signal.throwIfAborted();
			const result = await agent.request(methods.agent.session.prompt, {
				sessionId,
				prompt: [{ type: 'text', text: input }],
			});
			if (result.stopReason === 'cancelled' || context.signal.aborted)
				throw new Error(`${name} run cancelled.`);
			if (result.stopReason === 'refusal') throw new Error(`${name} refused the request.`);
			return output;
		} catch (error) {
			throw this.explain(error, open);
		} finally {
			context.signal.removeEventListener('abort', abort);
			open.close();
		}
	}

	async listModels(): Promise<CodingCatalog> {
		await mkdir(this.options.directory, { recursive: true });
		const open = await this.open(this.options.directory, {});
		try {
			await this.initialize(open);
		} catch (error) {
			throw this.explain(error, open);
		} finally {
			open.close();
		}
		return {
			providers: [
				{
					id: this.options.provider.id,
					name: this.options.provider.name,
					authentication: 'api-key',
					configured: true,
					managed: true,
					models: [],
				},
			],
		};
	}

	destroy(): void {
		for (const child of this.children) terminateProcessTree(child);
		this.children.clear();
	}

	private initialize(open: Open) {
		return open.connection.agent.request(methods.agent.initialize, {
			protocolVersion: PROTOCOL_VERSION,
			clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
			clientInfo: { name: 'kucedr', title: 'Kucedr', version: app.getVersion() },
		});
	}

	private async open(cwd: string, handlers: Handlers): Promise<Open> {
		requireUnrestrictedNetwork();
		const launch = this.options.launch;
		if (!launch) throw new Error(`${this.options.name} has no launch settings.`);
		const environment = { ...(await this.options.environment()), ...TELEMETRY_OPT_OUTS, ...launch.env };
		const executable = which(launch.command, environment);
		if (!executable)
			throw new Error(`${this.options.name} is not installed. Install it with: ${launch.install}`);
		const child = spawn(executable, [...launch.args], {
			cwd,
			env: environment,
			stdio: 'pipe',
			detached: process.platform !== 'win32',
			shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable),
			windowsHide: true,
		});
		this.children.add(child);
		let stderr = '';
		let failure: Error | undefined;
		child.stderr.on('data', (data: Buffer) => (stderr = (stderr + data.toString()).slice(-4000)));
		child.on('error', (error) => (failure = error));
		child.on('exit', (code) => {
			this.children.delete(child);
			failure ??= new Error(`${this.options.name} exited (${code ?? 'signal'}). ${stderr.trim()}`.trim());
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
	}

	private explain(error: unknown, open: Open): Error {
		if (error instanceof RequestError && error.code === -32000)
			return new Error(
				`${this.options.name} needs you to sign in. Sign in with its own command in a terminal, then try again.`
			);
		return open.failure() ?? (error instanceof Error ? error : new Error(String(error)));
	}
}
