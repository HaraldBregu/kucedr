import { createRequire } from 'node:module';
import path from 'node:path';
import {
	AutonomyLevel,
	ToolConfirmationOutcome,
	createSession,
	listModels,
	resumeSession,
	type ReasoningEffort,
} from '@factory/droid-sdk/node';
import { createFactoryClient, listSessions } from '@factory/droid-sdk/api';
import type { CodingThinkingLevel } from '../../../../../../src/shared/coding_types';
import type { AgentModule, SdkAdapter } from '../../../../../../src/main/coding/host/protocol';

const EXECUTE = 'Execute';
const EDITS = ['Edit', 'Create', 'MultiEdit', 'ApplyPatch'];

// The droid binary from @factory/cli-<platform>-<arch>, installed with this plugin.
const execPath = (): string => {
	try {
		const root = path.dirname(
			createRequire(import.meta.url).resolve(`@factory/cli-${process.platform}-${process.arch}/package.json`)
		);
		return path.join(root, 'bin', process.platform === 'win32' ? 'droid.exe' : 'droid');
	} catch {
		throw new Error(`Factory Droid does not support ${process.platform}/${process.arch}.`);
	}
};

// Factory Droid runs through its SDK with the API key saved in Settings > Coding, and asks
// Kucedr before any tool that changes or runs something, and whenever it has a question.
const run: SdkAdapter = async (turn, io) => {
	if (!turn.apiKey) throw new Error('Sign in to Factory Droid in Settings > Coding.');
	io.signal.throwIfAborted();
	const options = {
		apiKey: turn.apiKey,
		execPath: execPath(),
		abortSignal: io.signal,
		permissionHandler: async ({ toolUses }: { toolUses: { toolUse: { name: string }; details: Record<string, unknown> }[] }) => {
			if (turn.readOnly) return ToolConfirmationOutcome.Cancel;
			for (const { toolUse, details } of toolUses) {
				const summary = details.command ?? details.filePath ?? toolUse.name;
				if (!(await io.approve(toolUse.name, { command: String(summary) }))) return ToolConfirmationOutcome.Cancel;
			}
			return ToolConfirmationOutcome.ProceedOnce;
		},
		askUserHandler: async ({ questions }: { questions: { index: number; question: string; options: string[] }[] }) => {
			const response = await io.ask({
				toolName: 'AskUser',
				input: questions,
				kind: 'input',
				questions: questions.map((item) => ({ id: String(item.index), question: item.question, options: item.options })),
			});
			return {
				answers: questions.map((item) => ({
					index: item.index,
					question: item.question,
					answer: response.answers?.[String(item.index)] ?? '',
				})),
			};
		},
	};
	const session = turn.sessionId
		? await resumeSession(turn.sessionId, options)
		: await createSession({
				...options,
				cwd: turn.cwd,
				autonomyLevel: AutonomyLevel.Off,
				...(turn.modelId ? { modelId: turn.modelId } : {}),
				reasoningEffort: turn.thinking as ReasoningEffort,
			});
	io.saveSession(session.id);
	const interrupt = (): void => void session.interrupt().catch(() => undefined);
	io.signal.addEventListener('abort', interrupt, { once: true });
	const paths = new Map<string, string>();
	try {
		for await (const message of session.stream(turn.input, { includePartialMessages: true })) {
			if (message.type === 'assistant_text_delta') io.emit({ type: 'text-delta', delta: message.text });
			else if (message.type === 'thinking_text_delta') io.emit({ type: 'thinking-delta', delta: message.text });
			else if (message.type === 'tool_call') {
				const input = (message.input ?? {}) as Record<string, unknown>;
				const file = input.file_path ?? input.path;
				if (typeof file === 'string') paths.set(message.toolUseId, path.resolve(turn.cwd, file));
				if (message.name === EXECUTE)
					io.emit({ type: 'command-start', commandId: message.toolUseId, command: String(input.command ?? '') });
				else io.emit({ type: 'tool-start', toolCallId: message.toolUseId, toolName: message.name });
			} else if (message.type === 'tool_result') {
				if (message.toolName === EXECUTE)
					io.emit({
						type: 'command-end',
						commandId: message.toolUseId,
						exitCode: message.isError ? 1 : 0,
						cancelled: false,
						truncated: false,
					});
				else {
					const file = paths.get(message.toolUseId);
					io.emit({
						type: 'tool-end',
						toolCallId: message.toolUseId,
						toolName: message.toolName,
						isError: message.isError,
						...(EDITS.includes(message.toolName) && !message.isError && file ? { paths: [file] } : {}),
					});
				}
			} else if (message.type === 'result') {
				if (io.signal.aborted || ('interrupted' in message && message.interrupted))
					throw new Error('Factory Droid run cancelled.');
				if (!message.success)
					throw new Error(('error' in message && message.error?.message) || 'Factory Droid run failed.');
				return message.text;
			}
		}
		throw new Error('Factory Droid stopped without a result.');
	} finally {
		io.signal.removeEventListener('abort', interrupt);
		await session.close().catch(() => undefined);
	}
};

const agent: AgentModule = {
	run,

	// Checks the key against Factory's API, then lists the models Droid offers.
	async catalog(_home, apiKey) {
		if (!apiKey) return { models: [] };
		const { response } = await listSessions({ client: createFactoryClient({ apiKey }), query: { limit: 1 } });
		if (response?.status === 401 || response?.status === 403)
			throw new Error('Factory rejected this API key. Sign in again with a valid key.');
		if (!response?.ok) throw new Error(`Factory could not check the API key (HTTP ${response?.status}).`);
		const models = await listModels({ apiKey, execPath: execPath() });
		return {
			account: 'api_key',
			models: models.map((model) => ({
				id: model.id,
				name: model.displayName,
				reasoning: model.supportedReasoningEfforts.length > 0,
				thinkingLevels: model.supportedReasoningEfforts as CodingThinkingLevel[],
				contextWindow: 0,
			})),
		};
	},
};

export default agent;
