import {
	RUN_BUDGET_QUESTION_ID,
	RUN_BUDGET_TOOL_PREFIX,
	type AgentRunBudget,
	type AgentRunBudgetWarning,
} from '../../../shared/agent_types';
import type { RuntimeEvent } from '../types';
import { inputFingerprint } from '../permissions/input_fingerprint';
import { waitForUserInput } from '../user_input/user_input_pending';
import { phrase } from '../../phrase';

export class RunBudgetStopped extends Error {}

export class ChatRunBudget {
	private turns = 0;
	private tokens = 0;
	private readonly warned = new Set<keyof AgentRunBudget>();

	constructor(
		private readonly limits: AgentRunBudget,
		private readonly runId: string,
		private readonly windowId: number
	) {}

	*warnings(): Generator<AgentRunBudgetWarning> {
		for (const unit of ['turns', 'tokens'] as const) {
			const limit = this.limits[unit];
			const used = this[unit];
			if (limit === undefined || used < limit * 0.8 || this.warned.has(unit)) continue;
			this.warned.add(unit);
			yield { type: 'run_budget_warning', unit, used, limit };
		}
	}

	async *beforeCall(
		input: number,
		maxOutput: number,
		signal: AbortSignal
	): AsyncGenerator<RuntimeEvent, number> {
		const remaining = (this.limits.tokens ?? Infinity) - this.tokens - input;
		const reasons: string[] = [];
		if (this.limits.turns !== undefined && this.turns >= this.limits.turns)
			reasons.push(phrase('budgetTurns', { turns: this.turns, turns2: this.limits.turns }));
		if (remaining < 1)
			reasons.push(
				phrase('budgetTokens', { tokens: this.tokens, tokens2: this.limits.tokens, input })
			);
		if (reasons.length) {
			const requestId = crypto.randomUUID();
			const toolCallId = `${RUN_BUDGET_TOOL_PREFIX}${requestId}`;
			const expiresAtMs = Date.now() + 10 * 60_000;
			const fingerprint = inputFingerprint({ requestId, limits: this.limits });
			const response = waitForUserInput(
				{
					requestId,
					toolCallId,
					inputFingerprint: fingerprint,
					runId: this.runId,
					questionIds: [RUN_BUDGET_QUESTION_ID],
					expiresAtMs,
					windowId: this.windowId,
				},
				signal
			);
			yield {
				type: 'user_input_request',
				requestId,
				toolCallId,
				inputFingerprint: fingerprint,
				expiresAt: new Date(expiresAtMs).toISOString(),
				questions: [
					{
						id: RUN_BUDGET_QUESTION_ID,
						header: 'Run budget',
						question: phrase('budgetQuestion', { reasons: reasons.join(' ') }),
						options: [
							{ label: 'Stop', description: 'Finish this run here.' },
							{ label: 'Continue', description: 'Allow one more model call.' },
						],
					},
				],
			};
			const answers = await response;
			yield {
				type: 'user_input_result',
				requestId,
				toolCallId,
				status: answers ? 'resolved' : 'interrupted',
				answers: answers ?? [],
			};
			signal.throwIfAborted();
			if (answers?.[0]?.answer !== 'Continue') throw new RunBudgetStopped();
		}
		return remaining < 1 ? maxOutput : Math.min(maxOutput, remaining);
	}

	record(tokens: number): void {
		this.turns += 1;
		this.tokens += tokens;
	}
}
