import { promptMemory } from '../../memory/prompt';
import type { MemoryService } from '../../../shared/memory_types';
import { logSession } from '../../bots/log';
import { botOthers } from '../../bots/others';
import type { CodingSessions } from '../../coding/background';
import { currentWorkspace } from '../../workspaces/current';
import { addAssistantMessage, recordTurn, toResult, type SessionState } from '../session';
import { isAnonymous } from '../session/session_is_anonymous';
import type { RuntimeEvent, RuntimeInput } from '../types';
import { deliverFollowUps } from './run_follow_ups';

// The run of a bot that works on a coding agent: the agent answers in place of a model, with its own tools, in the workspace's files.
// The chat's turns are the turns of one coding session, which shows in Activity like any other and asks for approvals there.
// ponytail: only the agent's words reach the chat; its tool calls and commands are in the session's log in Activity.
export async function* harness(
	session: SessionState,
	input: RuntimeInput,
	signal: AbortSignal,
	coding?: CodingSessions,
	memory?: MemoryService
): AsyncGenerator<RuntimeEvent> {
	const { id, modelId, effort } = input.botHarness!;
	const agent = coding?.agents().find((item) => item.name === id);
	if (!coding || !agent)
		throw new Error(`This bot runs on the coding agent "${id}", which is not signed in. Sign in under Settings > Coding.`);
	const workspace = currentWorkspace();
	const model = modelId ?? agent.title;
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
	const remembered = stored ? promptMemory(stored, input.message) : '';
	const instructions = `${input.botPrompt ?? ''}${remembered ? `\n\n## Memory\nWhat you kept from earlier sessions. Apply it only when relevant.\n${remembered}` : ''}`;
	let task = input.message;
	do {
		let text = '';
		let turn!: ReturnType<CodingSessions['turn']>;
		const deltas = new ReadableStream<string>({
			start(controller) {
				turn = coding.turn(
					{
						id: session.id,
						name: id,
						folder: workspace.files,
						task,
						instructions,
						note: botOthers(coding, session.sessionsPath, session.id),
						model: modelId,
						effort,
						workspaceId: workspace.id,
					},
					(delta) => controller.enqueue(delta),
					signal
				);
				void turn.catch(() => undefined).then(() => controller.close());
			},
		});
		for await (const delta of deltas) {
			text += delta;
			yield { type: 'model_call_delta', delta };
		}
		const { status, error, changedFiles } = await turn;
		recordTurn(session, { content: text, model, toolCalls: [] });
		if (text) {
			yield { type: 'assistant_message', content: text, toolCalls: [] };
			addAssistantMessage(session, text, [], [], undefined, input.runId);
			// The agent keeps nothing between chats, so each one leaves a line in the bot's memory for the next.
			if (kept?.getConfig().enabled) await logSession(kept, session.id, task, text, changedFiles).catch(() => undefined);
		}
		if (status === 'failed') throw new Error(error ?? `${agent.title} failed.`);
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
