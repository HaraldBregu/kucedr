import { spawn } from 'node:child_process';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import {
	client,
	methods,
	ndJsonStream,
	PROTOCOL_VERSION,
	RequestError,
	type ClientConnection,
	type CreateElicitationRequest,
	type CreateElicitationResponse,
	type RequestPermissionRequest,
	type RequestPermissionResponse,
	type SessionConfigOption,
	type SessionUpdate,
} from '@agentclientprotocol/sdk';
import type { CodingModel } from '../../../shared/coding_types';
import { terminateProcessTree } from '../../agent/execution/terminate';
import { which } from '../harness/which';
import type { AgentModule } from './protocol';

interface Launch {
	readonly name: string;
	readonly command: string;
	readonly args: readonly string[];
	readonly env?: Readonly<Record<string, string>>;
	readonly install: string;
	/** The ACP auth method that signs in from Kucedr, through a URL the user opens in a browser. */
	readonly login?: string;
}

interface Handlers {
	readonly update?: (update: SessionUpdate) => void;
	readonly permission?: (request: RequestPermissionRequest) => Promise<RequestPermissionResponse>;
	readonly elicitation?: (request: CreateElicitationRequest) => Promise<CreateElicitationResponse>;
}

// Outside sign-in, a request to sign in is declined, so it surfaces as "not signed in".
const decline = async (): Promise<CreateElicitationResponse> => ({ action: 'cancel' });

// The session option that picks the model, when the agent has one.
const modelOption = (options?: readonly SessionConfigOption[] | null) => {
	const option = options?.find((item) => item.category === 'model' && item.type === 'select');
	return option?.type === 'select' ? option : undefined;
};

// Its choices as models named "Provider · Model": from the option's groups, or from a "Provider/Model" name.
export const acpModels = (options?: readonly SessionConfigOption[] | null): CodingModel[] =>
	(modelOption(options)?.options ?? []).flatMap((item) =>
		('group' in item ? item.options.map((choice) => ({ choice, group: item.name })) : [{ choice: item, group: '' }]).map(
			({ choice, group }) => {
				const slash = choice.name.indexOf('/');
				const name = group
					? `${group} · ${choice.name}`
					: slash > 0
						? `${choice.name.slice(0, slash)} · ${choice.name.slice(slash + 1)}`
						: choice.name;
				return { id: choice.value, name, reasoning: false, contextWindow: 0 };
			}
		)
	);

interface Open {
	readonly connection: ClientConnection;
	readonly failure: () => Error | undefined;
	readonly close: () => void;
}

// Runs a user-installed coding agent over the Agent Client Protocol.
export function acpAgent(launch: Launch): AgentModule {
	const { name } = launch;

	const open = (cwd: string, handlers: Handlers): Open => {
		const environment = { ...(process.env as Record<string, string>), ...launch.env };
		const executable = path.isAbsolute(launch.command) ? launch.command : which(launch.command, environment);
		if (!executable) throw new Error(`${name} is not installed. Install it with: ${launch.install}`);
		const child = spawn(executable, [...launch.args], {
			cwd,
			env: environment,
			stdio: 'pipe',
			detached: process.platform !== 'win32',
			shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(executable),
			windowsHide: true,
		});
		let stderr = '';
		let failure: Error | undefined;
		child.stderr.on('data', (data: Buffer) => (stderr = (stderr + data.toString()).slice(-4000)));
		child.on('error', (error) => (failure = error));
		child.on('exit', (code) => {
			failure ??= new Error(`${name} exited (${code ?? 'signal'}). ${stderr.trim()}`.trim());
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
		if (launch.login) {
			const elicitation = handlers.elicitation ?? decline;
			acp = acp.onRequest(methods.client.elicitation.create, ({ params }) => elicitation(params));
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
			clientCapabilities: {
				fs: { readTextFile: false, writeTextFile: false },
				terminal: false,
				...(launch.login ? { elicitation: { url: {} } } : {}),
			},
			clientInfo: { name: 'kucedr', title: 'Kucedr', version: '1.0.0' },
		});

	const explain = (error: unknown, opened: Open): Error => {
		if (error instanceof RequestError && error.code === -32000)
			return new Error(
				launch.login
					? `${name} is not signed in. Sign in from Settings > Coding, then try again.`
					: `${name} needs you to sign in. Sign in with its own command in a terminal, then try again.`
			);
		return opened.failure() ?? (error instanceof Error ? error : new Error(String(error)));
	};

	return {
		async run(run, io) {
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
						if (tool.kind === 'execute')
							io.emit({ type: 'command-start', commandId: value.toolCallId, command: tool.title });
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
						io.emit({
							type: 'command-end',
							commandId: value.toolCallId,
							exitCode: failed ? 1 : 0,
							cancelled: false,
							truncated: false,
						});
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
				return option
					? { outcome: { outcome: 'selected', optionId: option.optionId } }
					: { outcome: { outcome: 'cancelled' } };
			};
			const opened = open(run.cwd, { update, permission });
			const agent = opened.connection.agent;
			let sessionId = run.sessionId;
			const abort = (): void => {
				if (sessionId) void agent.notify(methods.agent.session.cancel, { sessionId }).catch(() => undefined);
				setTimeout(opened.close, 2000).unref();
			};
			io.signal.addEventListener('abort', abort, { once: true });
			try {
				const initialized = await initialize(opened);
				let options: readonly SessionConfigOption[] | null | undefined;
				if (sessionId && initialized.agentCapabilities?.loadSession) {
					loading = true;
					options = (await agent.request(methods.agent.session.load, { sessionId, cwd: run.cwd, mcpServers: [] }))
						.configOptions;
					loading = false;
				} else {
					const created = await agent.request(methods.agent.session.new, { cwd: run.cwd, mcpServers: [] });
					sessionId = created.sessionId;
					options = created.configOptions;
				}
				io.saveSession(sessionId);
				const model = modelOption(options);
				if (run.modelId && model && model.currentValue !== run.modelId && acpModels(options).some((item) => item.id === run.modelId))
					await agent.request(methods.agent.session.setConfigOption, { sessionId, configId: model.id, value: run.modelId });
				io.signal.throwIfAborted();
				const result = await agent.request(methods.agent.session.prompt, {
					sessionId,
					prompt: [{ type: 'text', text: run.input }],
				});
				if (result.stopReason === 'cancelled' || io.signal.aborted) throw new Error(`${name} run cancelled.`);
				if (result.stopReason === 'refusal') throw new Error(`${name} refused the request.`);
				return output;
			} catch (error) {
				throw explain(error, opened);
			} finally {
				io.signal.removeEventListener('abort', abort);
				opened.close();
			}
		},

		async check(cwd) {
			const opened = open(cwd, {});
			try {
				await initialize(opened);
			} catch (error) {
				throw explain(error, opened);
			} finally {
				opened.close();
			}
		},

		// Agents that sign in on their own list the models a new session offers.
		async catalog(home) {
			const opened = open(home, {});
			try {
				await initialize(opened);
				const session = await opened.connection.agent.request(methods.agent.session.new, { cwd: home, mcpServers: [] });
				return { managed: true, models: acpModels(session.configOptions) };
			} catch (error) {
				throw explain(error, opened);
			} finally {
				opened.close();
			}
		},

		...(launch.login ? signIn(launch.login) : {}),
	};

	// Signed in means a session opens without asking to sign in.
	function signIn(methodId: string): Pick<AgentModule, 'catalog' | 'login' | 'logout'> {
		return {
			async catalog(home) {
				const opened = open(home, {});
				try {
					await initialize(opened);
					const session = await opened.connection.agent.request(methods.agent.session.new, { cwd: home, mcpServers: [] });
					return { account: 'oauth', models: acpModels(session.configOptions) };
				} catch (error) {
					if (error instanceof RequestError && error.code === -32000) return { models: [] };
					throw explain(error, opened);
				} finally {
					opened.close();
				}
			},

			async login(home, _apiKey, io) {
				const opened = open(home, {
					elicitation: async (request) => {
						if (request.mode !== 'url' || !('url' in request)) return { action: 'decline' };
						io.auth({ type: 'auth-url', url: String(request.url), instructions: request.message });
						return { action: 'accept' };
					},
				});
				const abort = (): void => opened.close();
				io.signal.addEventListener('abort', abort, { once: true });
				try {
					await initialize(opened);
					await opened.connection.agent.request(methods.agent.authenticate, { methodId });
					return { configured: true, type: 'oauth', source: home };
				} catch (error) {
					if (io.signal.aborted) throw new Error(`${name} sign-in cancelled.`, { cause: error });
					throw explain(error, opened);
				} finally {
					io.signal.removeEventListener('abort', abort);
					opened.close();
				}
			},

			async logout(home) {
				const opened = open(home, {});
				try {
					await initialize(opened);
					await opened.connection.agent.request(methods.agent.logout, {});
				} catch (error) {
					throw explain(error, opened);
				} finally {
					opened.close();
				}
			},
		};
	}
}
