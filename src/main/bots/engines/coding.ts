import { formatUploadedTextFile, type PromptAttachmentBlock } from '../../agent/attachments';
import { deliverFollowUps } from '../../agent/runner/run_follow_ups';
import { addAssistantMessage, recordTurn, toResult, type SessionState } from '../../agent/session';
import { isAnonymous } from '../../agent/session/session_is_anonymous';
import { toTextContent } from '../../agent/session/session_to_text_content';
import { debugNote } from '../../agent/system/debug';
import type { RuntimeEvent, RuntimeInput } from '../../agent/types';
import type { CodingSessions } from '../../coding/background';
import type { HostTools } from '../../coding/host/protocol';
import { codingHarnesses } from '../../coding/harnesses';
import { promptMemory } from '../../memory/prompt';
import { unlogged } from '../../memory/unlogged';
import type { Bot } from '../../../shared/bot';
import type { CoderInteraction, CoderInteractionResponse } from '../../../shared/coding_types';
import type { MemoryService } from '../../../shared/memory_types';
import { currentWorkspace } from '../../workspaces/current';
import { logSession } from '../log';
import { botOthers } from '../others';
import { interaction } from './interaction';

// What a turn of a bot on a coding agent runs with. system: who the bot is and what kind of session this is; attach: the agent's
// turn ran on while the app was closed and is followed from there; memory: the bot's own, none for another user's task (remote);
// tools: the app's bot tools, which the agent is offered beside its own.
export interface CodingRun {
	readonly harness: NonNullable<Bot['harness']>;
	readonly system: string;
	readonly tools: HostTools;
	readonly coding?: CodingSessions;
	readonly memory?: MemoryService;
	readonly permit?: (request: CoderInteraction) => Promise<CoderInteractionResponse> | undefined;
	readonly attach?: boolean;
	readonly remote?: boolean;
}

// The run of a bot that works on a coding agent: the agent answers in place of a model, with its own tools, in the workspace's files.
// The chat's turns are the turns of one coding session, which shows in Activity like any other. With the user in the chat the agent's
// approvals and questions are put to them there; in a task another bot or a chat from a channel handed over they go there
// (permit); in any other background run they wait in Activity.
// ponytail: only the agent's words reach the chat; its tool calls and commands are in the session's log in Activity.
export async function* codingRun(
	session: SessionState,
	input: RuntimeInput,
	signal: AbortSignal,
	{ harness, system, tools, coding, memory, permit, attach, remote }: CodingRun
): AsyncGenerator<RuntimeEvent> {
	const { id, modelId, effort, toolMode, ...modes } = harness;
	let agent = coding?.agents().find((item) => item.name === id);
	let failure: string | undefined;
	if (coding && !agent && !attach) {
		failure = await coding.check(id);
		agent = coding.agents().find((item) => item.name === id);
	}
	if (!coding || (!agent && !attach))
		throw new Error(failure ? `This bot runs on the coding agent "${id}", which cannot be used: ${failure}` : `This bot runs on the coding agent "${id}", which is not signed in. Sign in under Settings > Coding.`);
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
	// Who the bot is goes into the agent's system prompt on every turn; its memory goes ahead of the chat's first message and,
	// on later turns, only what is new in it, since it changes from turn to turn and a changed system prompt is read again in full.
	const instructions = remembered ? `## Memory\nWhat you kept from earlier sessions. Apply it only when relevant.\n${remembered}` : '';
	const windowId = input.approvalWindowId;
	// In a chat with the user that no window sent from, such as one that goes on after a restart, approvals wait in Activity.
	const shown = (request: CoderInteraction): boolean => windowId !== undefined || (input.type === 'default' && request.kind === 'input');
	// What the app itself says to the bot, such as that it closed in the middle of a turn, comes as a message of its own.
	let task = input.message || (input.messages ?? []).map((message) => toTextContent(message.content)).join('\n');
	if (input.explicitSkill) task = `Use the "${input.explicitSkill}" skill.\n\n${task}`;
	// The attachments go with the first message: text files as part of it, images and PDFs as they are.
	const asked = attach ? undefined : session.messages.at(-1);
	const sent = (asked?.role === 'user' && typeof asked.content !== 'string' ? asked.content : []) as PromptAttachmentBlock[];
	let texts = sent.flatMap((file) => (file.type === 'text_file' ? [formatUploadedTextFile(file.text)] : []));
	let files = sent.flatMap((file) => (file.type === 'image' || file.type === 'document' ? [{ name: file.name, mimeType: file.mimeType, base64: file.base64 }] : []));
	do {
		// Every agent starts over the same way: its session is dropped, and the next message opens a new one with the bot's instructions.
		if (/^\/(clear|new)\s*$/.test(task)) {
			await coding.remove(session.id);
			const cleared = `${title} starts over with an empty context from your next message.`;
			recordTurn(session, { content: cleared, model, toolCalls: [] });
			yield { type: 'model_call_delta', delta: cleared };
			yield { type: 'assistant_message', content: cleared, toolCalls: [] };
			addAssistantMessage(session, cleared, [], [], undefined, input.runId);
			break;
		}
		let text = '';
		let turn!: ReturnType<CodingSessions['turn']>;
		const ended = new AbortController();
		const items = new ReadableStream<string | { request: CoderInteraction; answer: (response: CoderInteractionResponse) => void }>({
			start(controller) {
				turn = coding.turn(
					{
						id: session.id,
						name: id,
						folder: workspace.files,
						task: [task, ...texts].filter(Boolean).join('\n\n'),
						files,
						system: system + debugNote(),
						instructions,
						note: remote ? undefined : botOthers(coding, session.sessionsPath, session.id),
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
					signal
				);
				void turn.catch(() => undefined).then(() => {
					controller.close();
					ended.abort();
				});
			},
		});
		for await (const item of items) {
			if (typeof item !== 'string') {
				item.answer(yield* interaction(item.request, input.runId!, windowId, AbortSignal.any([signal, ended.signal])));
				continue;
			}
			text += item;
			yield { type: 'model_call_delta', delta: item };
		}
		const { status, error, changedFiles, task: worked } = await turn;
		attach = false;
		texts = [];
		files = [];
		recordTurn(session, { content: text, model, toolCalls: [] });
		if (text) {
			yield { type: 'assistant_message', content: text, toolCalls: [] };
			addAssistantMessage(session, text, [], [], undefined, input.runId);
			// The agent keeps nothing between chats, so each one leaves a line in the bot's memory for the next.
			if (kept?.getConfig().enabled) await logSession(kept, session.id, task || worked, text, changedFiles).catch(() => undefined);
		}
		if (status === 'failed') throw new Error(error ?? `${title} failed.`);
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
