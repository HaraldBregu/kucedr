import { mkdir } from 'node:fs/promises';
import type { CodingModel, CodingThinkingLevel } from '../../../../../../src/shared/coding_types';
import type { AgentModule, HostIO, SdkAdapter } from '../../../../../../src/main/coding/host/protocol';
import { AppServerRpc } from './rpc';

type Item = {
	id: string;
	type: string;
	text?: string;
	tool?: string;
	status?: string;
	error?: unknown;
	command?: string;
	exitCode?: number;
	changes?: { path: string }[];
};
type Model = {
	model: string;
	displayName: string;
	supportedReasoningEfforts: { reasoningEffort: string }[];
};

const TOOL_ITEMS = ['fileChange', 'mcpToolCall', 'dynamicToolCall', 'collabToolCall', 'webSearch', 'imageView'];

const CHATGPT = 'ChatGPT account';
const API_KEY = 'OpenAI API key';

const ask = async (io: HostIO, question: string, options?: string[]): Promise<string> => {
	const response = await io.ask({
		toolName: 'login',
		input: question,
		kind: 'input',
		questions: [{ id: 'answer', question, ...(options ? { options } : { secret: true, provider: 'openai' }) }],
	});
	const answer = response.answers?.answer;
	if (!response.approved || !answer) throw new Error('Codex login cancelled.');
	return answer;
};

const open = async (home: string, ephemeralCredentials = false): Promise<AppServerRpc> => {
	await mkdir(home, { recursive: true });
	const rpc = new AppServerRpc(home, ephemeralCredentials);
	await rpc.initialize();
	return rpc;
};

// Codex runs `codex app-server` with Kucedr's sign-in or API key, and asks Kucedr before any
// command, file change or extra permission, and whenever it has a question.
const run: SdkAdapter = async (turn, io) => {
	io.signal.throwIfAborted();
	const rpc = await open(turn.home, Boolean(turn.apiKey));
	let threadId: string | undefined;
	let turnId: string | undefined;
	let output = '';
	const streamed = new Set<string>();
	let finish!: () => void;
	let fail!: (error: Error) => void;
	const completion = new Promise<void>((resolve, reject) => {
		finish = resolve;
		fail = reject;
	});
	void completion.catch(() => undefined);
	const abort = (): void => {
		if (threadId && turnId) void rpc.request('turn/interrupt', { threadId, turnId }).catch(() => undefined);
		fail(new Error('Codex run cancelled.'));
		rpc.close();
	};
	rpc.onClose = fail;
	rpc.onRequest = async (method, params) => {
		if (params.threadId !== threadId) throw new Error('Request does not belong to the active session.');
		io.signal.throwIfAborted();
		if (method === 'item/tool/requestUserInput') {
			const questions = params.questions as { id: string; question: string; options?: { label: string }[] }[];
			const response = await io.ask({
				toolName: 'request_user_input',
				input: params,
				kind: 'input',
				questions: questions.map((question) => ({
					id: question.id,
					question: question.question,
					options: question.options?.map((option) => option.label),
				})),
			});
			return {
				answers: Object.fromEntries(
					Object.entries(response.answers ?? {}).map(([id, answer]) => [id, { answers: [answer] }])
				),
			};
		}
		if (
			method === 'item/commandExecution/requestApproval' ||
			method === 'item/fileChange/requestApproval' ||
			method === 'item/permissions/requestApproval'
		) {
			const approved = !turn.readOnly && (await io.approve(method.split('/')[1], params));
			if (method === 'item/permissions/requestApproval')
				return { permissions: approved ? params.permissions : {}, scope: 'turn' };
			return { decision: approved ? 'accept' : 'decline' };
		}
		throw new Error(`Unsupported Codex interaction: ${method}`);
	};
	rpc.onNotification = (method, params) => {
		if (params.threadId !== threadId) return;
		if (method === 'turn/started') turnId = (params.turn as { id: string }).id;
		if (method === 'item/agentMessage/delta') {
			const delta = String(params.delta ?? '');
			streamed.add(String(params.itemId));
			output += delta;
			io.emit({ type: 'text-delta', delta });
		} else if (method === 'item/reasoning/summaryTextDelta') {
			io.emit({ type: 'thinking-delta', delta: String(params.delta ?? '') });
		} else if (method === 'item/commandExecution/outputDelta') {
			io.emit({ type: 'command-output', commandId: String(params.itemId), delta: String(params.delta ?? '') });
		} else if (method === 'item/started' || method === 'item/completed') {
			const item = params.item as Item;
			const started = method === 'item/started';
			if (item.type === 'agentMessage' && !started && item.text && !streamed.has(item.id)) {
				output += item.text;
				io.emit({ type: 'text-delta', delta: item.text });
			} else if (item.type === 'commandExecution') {
				if (started) io.emit({ type: 'command-start', commandId: item.id, command: item.command ?? '' });
				else
					io.emit({
						type: 'command-end',
						commandId: item.id,
						exitCode: item.exitCode,
						cancelled: item.status === 'declined',
						truncated: false,
					});
			} else if (TOOL_ITEMS.includes(item.type)) {
				if (started) io.emit({ type: 'tool-start', toolCallId: item.id, toolName: item.tool ?? item.type });
				else
					io.emit({
						type: 'tool-end',
						toolCallId: item.id,
						toolName: item.tool ?? item.type,
						isError: Boolean(item.error) || item.status === 'failed' || item.status === 'declined',
						...(item.type === 'fileChange' && item.status === 'completed'
							? { paths: (item.changes ?? []).map((change) => change.path) }
							: {}),
					});
			}
		} else if (method === 'turn/completed') {
			const result = params.turn as { status: string; error?: { message: string } };
			if (result.status === 'failed') fail(new Error(result.error?.message ?? 'Codex run failed.'));
			else if (result.status === 'interrupted') fail(new Error('Codex run cancelled.'));
			else finish();
		}
	};
	io.signal.addEventListener('abort', abort, { once: true });
	try {
		io.signal.throwIfAborted();
		if (turn.apiKey) await rpc.request('account/login/start', { type: 'apiKey', apiKey: turn.apiKey });
		const thread = await rpc.request<{ thread: { id: string } }>(turn.sessionId ? 'thread/resume' : 'thread/start', {
			...(turn.sessionId ? { threadId: turn.sessionId } : {}),
			cwd: turn.cwd,
			model: turn.modelId || undefined,
			approvalPolicy: turn.readOnly ? 'never' : 'on-request',
			approvalsReviewer: 'user',
			sandbox: turn.readOnly ? 'read-only' : 'workspace-write',
		});
		threadId = thread.thread.id;
		io.signal.throwIfAborted();
		await rpc.request('turn/start', {
			threadId,
			input: [{ type: 'text', text: turn.input, text_elements: [] }],
			effort: turn.thinking === 'off' ? 'none' : turn.thinking === 'max' ? 'xhigh' : turn.thinking,
		});
		io.saveSession(threadId);
		await completion;
		return output;
	} finally {
		io.signal.removeEventListener('abort', abort);
		rpc.onClose = undefined;
		rpc.close();
	}
};

const agent: AgentModule = {
	run,

	async catalog(home) {
		const rpc = await open(home);
		try {
			const account = await rpc.request<{ account: { type: string } | null }>('account/read', {});
			const models: CodingModel[] = [];
			let cursor: string | null = null;
			do {
				const page: { data: Model[]; nextCursor: string | null } = await rpc.request('model/list', {
					limit: 100,
					cursor,
				});
				models.push(
					...page.data.map((model) => ({
						id: model.model,
						name: model.displayName,
						reasoning: model.supportedReasoningEfforts.length > 0,
						thinkingLevels: model.supportedReasoningEfforts.map(
							(item) => (item.reasoningEffort === 'none' ? 'off' : item.reasoningEffort) as CodingThinkingLevel
						),
						contextWindow: 0,
					}))
				);
				cursor = page.nextCursor;
			} while (cursor);
			const type = account.account?.type;
			return { ...(type ? { account: type === 'chatgpt' ? 'oauth' : 'api_key' } : {}), models };
		} finally {
			rpc.close();
		}
	},

	async login(home, apiKey, io) {
		io.signal.throwIfAborted();
		const rpc = await open(home);
		let loginId: string | undefined;
		let complete!: () => void;
		let fail!: (error: Error) => void;
		const completion = new Promise<void>((resolve, reject) => {
			complete = resolve;
			fail = reject;
		});
		void completion.catch(() => undefined);
		rpc.onClose = fail;
		rpc.onNotification = (method, params) => {
			if (method !== 'account/login/completed') return;
			if (params.success) complete();
			else fail(new Error(String(params.error ?? 'Codex login failed.')));
		};
		const abort = (): void => {
			if (loginId) void rpc.request('account/login/cancel', { loginId }).catch(() => undefined);
			fail(new Error('Codex login cancelled.'));
			rpc.close();
		};
		io.signal.addEventListener('abort', abort, { once: true });
		try {
			const key =
				apiKey ??
				((await ask(io, 'Sign in to Codex with', [CHATGPT, API_KEY])) === API_KEY
					? await ask(io, 'OpenAI API key')
					: undefined);
			if (key) {
				await rpc.request('account/login/start', { type: 'apiKey', apiKey: key });
				return { configured: true, type: 'api_key', source: home };
			}
			const login = await rpc.request<{ loginId: string; authUrl: string }>('account/login/start', {
				type: 'chatgpt',
			});
			loginId = login.loginId;
			io.auth({ type: 'auth-url', url: login.authUrl, instructions: 'Complete sign-in in your browser.' });
			await completion;
			return { configured: true, type: 'oauth', source: home };
		} finally {
			io.signal.removeEventListener('abort', abort);
			rpc.onClose = undefined;
			rpc.close();
		}
	},

	async logout(home) {
		const rpc = await open(home);
		try {
			await rpc.request('account/logout', {});
		} finally {
			rpc.close();
		}
	},

	async deleteSession(home, id) {
		const rpc = await open(home);
		try {
			await rpc.request('thread/delete', { threadId: id });
		} finally {
			rpc.close();
		}
	},
};

export default agent;
