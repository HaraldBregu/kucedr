import type { CoderInteraction, CoderInteractionResponse } from '../../../shared/coding_types';
import { waitForToolPermission } from '../../agent/permissions/permissions_pending';
import { inputFingerprint } from '../../agent/permissions/input_fingerprint';
import type { RuntimeEvent } from '../../agent/types';
import { waitForUserInput } from '../../agent/user_input/user_input_pending';
import { phrase } from '../../phrase';

// What a coding agent asks while it answers in a bot's chat, put to the user in that chat: an approval as the chat's own
// approval card, a question as the chat's own question card. An approval left alone for two minutes is declined, a question after ten.
export async function* interaction(
	request: CoderInteraction,
	runId: string,
	windowId: number | undefined,
	signal: AbortSignal
): AsyncGenerator<RuntimeEvent, CoderInteractionResponse> {
	const toolCallId = crypto.randomUUID();
	const started = Date.now();
	if (request.kind === 'input') {
		// A key or password is never typed into a chat.
		if (!request.questions?.length || request.questions.some((question) => question.secret)) return { approved: false };
		const questions = request.questions.map((question) => ({
			id: question.id,
			header: phrase('agentQuestion'),
			question: question.question,
			options: (question.options ?? []).map((label) => ({ label, description: '' })),
		}));
		const input = { questions };
		const fingerprint = inputFingerprint(input);
		const requestId = crypto.randomUUID();
		const expiresAtMs = started + 10 * 60_000;
		yield { type: 'tool_call_start', toolCallId, toolName: 'ask', input };
		yield { type: 'user_input_request', requestId, toolCallId, questions, expiresAt: new Date(expiresAtMs).toISOString(), inputFingerprint: fingerprint };
		const answers = await waitForUserInput(
			{ requestId, runId, toolCallId, inputFingerprint: fingerprint, questionIds: questions.map((question) => question.id), expiresAtMs, windowId },
			signal
		);
		const status = answers ? 'resolved' : 'interrupted';
		yield { type: 'user_input_result', requestId, toolCallId, status, answers: answers ?? [] };
		yield { type: 'tool_call_end', toolCallId, toolName: 'ask', input, output: { status, answers: answers ?? [] }, isError: !answers, durationMs: Date.now() - started };
		return answers
			? { approved: true, answers: Object.fromEntries(answers.map((answer) => [answer.questionId, answer.answer])) }
			: { approved: false };
	}
	const input =
		request.input && typeof request.input === 'object' && !Array.isArray(request.input)
			? (request.input as Record<string, unknown>)
			: { command: String(request.input ?? request.toolName) };
	const fingerprint = inputFingerprint(input);
	const approvalId = crypto.randomUUID();
	const expiresAtMs = started + 120_000;
	yield { type: 'tool_call_start', toolCallId, toolName: request.toolName, input };
	yield {
		type: 'tool_permission_request',
		approvalId,
		toolCallId,
		toolName: request.toolName,
		input,
		mode: 'ask',
		targets: [],
		reason: 'host_execution',
		persistable: false,
		timed: false,
		allowOnce: true,
		expiresAt: new Date(expiresAtMs).toISOString(),
		inputFingerprint: fingerprint,
	};
	const approved =
		(await waitForToolPermission({ approvalId, runId, toolName: request.toolName, inputFingerprint: fingerprint, expiresAtMs, windowId }, signal)) ===
		'approve';
	yield {
		type: 'tool_call_end',
		toolCallId,
		toolName: request.toolName,
		input,
		output: approved ? 'Allowed.' : 'Declined.',
		isError: !approved,
		durationMs: Date.now() - started,
		permissionOutcome: approved ? 'approve' : 'reject',
	};
	return { approved };
}
