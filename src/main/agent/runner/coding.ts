import { formatUploadedTextFile, type PromptAttachmentBlock } from '../attachments';
import { deliverFollowUps } from './run_follow_ups';
import { addAssistantMessage, recordTurn, toResult, type SessionState } from '../session';
import { isAnonymous } from '../session/session_is_anonymous';
import { toTextContent } from '../session/session_to_text_content';
import { debugNote } from '../system/debug';
import type { RuntimeEvent, RuntimeInput, ToolCall } from '../types';
import type { CodingSessions } from '../../coding/background';
import type { HostTools } from '../../coding/host/protocol';
import { codingHarnesses } from '../../coding/harnesses';
import { promptMemory } from '../../memory/prompt';
import { unlogged } from '../../memory/unlogged';
import type { ChatHarness, CoderInteraction, CoderInteractionResponse } from '../../../shared/coding_types';
import type { MemoryService } from '../../../shared/memory_types';
import { currentWorkspace } from '../../workspaces/current';
import { interaction } from './interaction';
import { movedWorkspace } from './moved';
import { phrase } from '../../phrase';

// What the app's tools do while a coding agent answers, put into the chat by the turn in progress: show ends once the chat has
// taken the events of a call, which it makes under a signal that ends with the turn. Between turns there is none.
export interface CodingPort {
	show?: (call: ToolCall, events: (signal: AbortSignal) => AsyncGenerator<RuntimeEvent, void>) => Promise<void>;
}

// What a turn of a chat on a coding agent runs with. of: whose chat it is, a bot's or the main agent's; system: who answers and
// what kind of session this is; attach: the agent's turn ran on while the app was closed and is followed from there; memory: the
// one of who answers; tools: the app's tools for it, which the agent is offered beside its own, and port: where they show what
// they do; note: what is said ahead of each message; log: what keeps a line of each turn in the memory.
export interface CodingRun {
	readonly harness: ChatHarness;
	readonly of: 'bot' | 'chat';
	readonly system: string;
	readonly tools: HostTools;
	readonly port?: CodingPort;
	readonly coding?: CodingSessions;
	readonly memory?: MemoryService;
	readonly permit?: (request: CoderInteraction) => Promise<CoderInteractionResponse> | undefined;
	readonly attach?: boolean;
	readonly note?: () => string;
	readonly log?: (memory: MemoryService, session: string, asked: string | undefined, reply: string, files: readonly string[]) => Promise<void>;
}

type Asked = { request: CoderInteraction; answer: (response: CoderInteractionResponse) => void };
type Shown = { call: ToolCall; events: (signal: AbortSignal) => AsyncGenerator<RuntimeEvent, void>; done: () => void };

// The run of a chat a coding agent answers in, a bot's or the main agent's: the agent answers in place of a model, with its own
// tools, in the workspace's files. The chat's turns are the turns of one coding session, which shows in Activity like any other.
// With the user in the chat the agent's approvals and questions are put to them there; in a task another bot or a chat from a
// channel handed over they go there (permit); in any other background run they wait in Activity.
// ponytail: of the agent's own work only its words reach the chat; its tool calls and commands are in the session's log in Activity.
export async function* codingRun(
	session: SessionState,
	input: RuntimeInput,
	signal: AbortSignal,
	{ harness, of, system, tools, port, coding, memory, permit, attach, note, log }: CodingRun
): AsyncGenerator<RuntimeEvent> {
	const { id, modelId, effort, toolMode, ...modes } = harness;
	let agent = coding?.agents().find((item) => item.name === id);
	let failure: string | undefined;
	if (coding && !agent && !attach) {
		failure = await coding.check(id);
		agent = coding.agents().find((item) => item.name === id);
	}
	if (!coding || (!agent && !attach))
		throw new Error(failure ? phrase(`${of}HarnessUnusable`, { id, failure }) : phrase(`${of}HarnessSignedOut`, { id }));
	const workspace = currentWorkspace();
	const title = agent?.title ?? codingHarnesses().find(({ info }) => info.id === id)?.info.name ?? id;
	const model = modelId ?? title;
	yield {
		type: 'run_started',
		...(input.runId ? { runId: input.runId } : {}),
		sessionId: session.id,
		model,
		providerId: id,
		tools: [],
	};
	const kept = memory && !isAnonymous(session.sessionsPath, session.id) ? memory : undefined;
	const stored = kept?.getConfig().includeInPrompt ? await kept.read().catch(() => null) : null;
	// The line this chat left in the memory about itself is left out: the agent has its own turns.
	const remembered = stored ? promptMemory(unlogged(stored, session.id), input.message) : '';
	// Who answers goes into the agent's system prompt on every turn; its memory goes ahead of the chat's first message and,
	// on later turns, only what is new in it, since it changes from turn to turn and a changed system prompt is read again in full.
	const instructions = remembered ? `## Memory\nWhat you kept from earlier sessions. Apply it only when relevant.\n${remembered}` : '';
	const windowId = input.approvalWindowId;
	// In a chat with the user that no window sent from, such as one that goes on after a restart, approvals wait in Activity.
	const shown = (request: CoderInteraction): boolean => windowId !== undefined || (input.type === 'default' && request.kind === 'input');
	// What the app itself says in the chat, such as that it closed in the middle of a turn, comes as a message of its own, or ahead
	// of the user's.
	const internal = (input.messages ?? []).map((message) => toTextContent(message.content)).join('\n');
	let task = input.message || internal;
	let told = input.message ? internal : '';
	if (input.explicitSkill) task = `Use the "${input.explicitSkill}" skill.\n\n${task}`;
	// The attachments go with the first message: text files as part of it, images and PDFs as they are.
	const asked = attach ? undefined : session.messages.at(-1);
	const sent = (asked?.role === 'user' && typeof asked.content !== 'string' ? asked.content : []) as PromptAttachmentBlock[];
	let texts = sent.flatMap((file) => (file.type === 'text_file' ? [formatUploadedTextFile(file.text)] : []));
	let files = sent.flatMap((file) => (file.type === 'image' || file.type === 'document' ? [{ name: file.name, mimeType: file.mimeType, base64: file.base64 }] : []));
	do {
		// Every agent starts over the same way: its session is dropped, and the next message opens a new one with the same instructions.
		if (/^\/(clear|new)\s*$/.test(task)) {
			await coding.remove(session.id);
			const cleared = phrase('botStartsOver', { title });
			recordTurn(session, { content: cleared, model, toolCalls: [] });
			yield { type: 'model_call_delta', delta: cleared };
			yield { type: 'assistant_message', content: cleared, toolCalls: [] };
			addAssistantMessage(session, cleared, [], [], undefined, input.runId);
			break;
		}
		let text = '';
		const calls: ToolCall[] = [];
		let turn!: ReturnType<CodingSessions['turn']>;
		const ended = new AbortController();
		// A chat that moved to another workspace goes on there in a run of its own, so the turn here ends with the move.
		const moved = new AbortController();
		const live = AbortSignal.any([signal, ended.signal, moved.signal]);
		const items = new ReadableStream<string | Asked | Shown>({
			start(controller) {
				if (port) port.show = (call, events) => new Promise((done) => controller.enqueue({ call, events, done }));
				turn = coding.turn(
					{
						id: session.id,
						name: id,
						folder: workspace.files,
						task: [task, ...texts].filter(Boolean).join('\n\n'),
						files,
						system: system + debugNote(),
						instructions,
						note: [told, note?.()].filter(Boolean).join('\n\n') || undefined,
						model: modelId,
						effort,
						toolMode,
						modes,
						workspaceId: workspace.id,
						attach,
					},
					{
						tools,
						text: (delta) => controller.enqueue(delta),
						ask: (request) => (shown(request) ? new Promise((answer) => controller.enqueue({ request, answer })) : permit?.(request)),
					},
					AbortSignal.any([signal, moved.signal])
				);
				void turn.catch(() => undefined).then(() => {
					if (port) port.show = undefined;
					controller.close();
					ended.abort();
				});
			},
		});
		for await (const item of items) {
			if (typeof item === 'string') {
				text += item;
				yield { type: 'model_call_delta', delta: item };
			} else if ('request' in item) item.answer(yield* interaction(item.request, input.runId!, windowId, live));
			else
				try {
					// A call the turn no longer waits for is not made after it.
					if (!live.aborted) yield* item.events(live);
					if (item.call.result) calls.push(item.call);
					if (movedWorkspace(item.call)) moved.abort();
				} catch {
					// A call that was cut off has no result, and says so to the agent.
				} finally {
					item.done();
				}
		}
		const { status, error, changedFiles, task: worked } = await turn;
		attach = false;
		told = '';
		texts = [];
		files = [];
		recordTurn(session, { content: text, model, toolCalls: [] });
		// The app's tools the agent used stay in the chat ahead of its reply, as a model's do.
		if (calls.length) addAssistantMessage(session, '', calls, [], undefined, input.runId);
		if (text) {
			yield { type: 'assistant_message', content: text, toolCalls: [] };
			addAssistantMessage(session, text, [], [], undefined, input.runId);
			// The agent keeps nothing between chats, so each one leaves a line in the memory for the next.
			if (log && kept?.getConfig().enabled) await log(kept, session.id, task || worked, text, changedFiles).catch(() => undefined);
		}
		if (moved.signal.aborted) {
			session.stopReason = 'moved';
			break;
		}
		if (status === 'failed') throw new Error(error ?? phrase('botEngineFailed', { title }));
		if (status !== 'idle') {
			session.stopReason = 'cancelled';
			break;
		}
		const followUps = input.followUps?.() ?? [];
		yield* deliverFollowUps(session, { ...input, followUps: () => followUps });
		task = followUps.map((followUp) => followUp.text).join('\n\n');
	} while (task);
	yield { type: 'run_finished', result: toResult(session, 'success') };
}
