import type { SessionUsage, Tool } from '../types';

export class ExecutionBudget {
	readonly usage = { inputTokens: 0, outputTokens: 0 };
	calls = 0;
	paidCalls = 0;
	outputBytes = 0;
	unreportedModelCalls = 0;
	estimatedTokens = 0;
	costMicros = 0;
	unknownCost = false;
	monthStopped = false;
	private reservedTokens = 0;
	private reservedMicros = 0;
	private synthesisOnly = false;
	exhausted = false;

	constructor(
		readonly limits: {
			tokens?: number;
			calls?: number;
			paid?: number;
			output?: number;
			micros?: () => number | undefined;
		} = {}
	) {}

	wouldExceed(calls: Array<{ tool: Tool | undefined; input: Record<string, unknown> }>): boolean {
		if (this.synthesisOnly) return true;
		let total = this.calls;
		let paid = this.paidCalls;
		for (const { tool, input } of calls) {
			const capability =
				typeof tool?.capability === 'function' ? tool.capability(input) : tool?.capability;
			total += 1;
			if (capability?.effects.includes('paid'))
				paid += typeof input.count === 'number' ? input.count : 1;
		}
		return (
			this.exhausted || total > (this.limits.calls ?? 100) || paid > (this.limits.paid ?? 3)
		);
	}

	admit(tool: Tool | undefined, input: Record<string, unknown>): string | undefined {
		const capability =
			typeof tool?.capability === 'function' ? tool.capability(input) : tool?.capability;
		const paid =
			capability?.effects.includes('paid') === true
				? typeof input.count === 'number'
					? input.count
					: 1
				: 0;
		if (
			this.synthesisOnly ||
			this.exhausted ||
			this.calls >= (this.limits.calls ?? 100) ||
			(paid > 0 && this.paidCalls + paid > (this.limits.paid ?? 3))
		) {
			this.exhausted = true;
			return 'Execution budget exhausted; this action was not executed.';
		}
		this.calls += 1;
		this.paidCalls += paid;
		return undefined;
	}

	allowSynthesis(): void {
		this.exhausted = false;
		this.synthesisOnly = true;
	}

	isSynthesisOnly(): boolean {
		return this.synthesisOnly;
	}

	observeOutput(bytes: number): void {
		this.outputBytes += bytes;
		if (this.outputBytes >= (this.limits.output ?? 2_000_000)) this.exhausted = true;
	}

	reserveModel(
		inputTokens: number,
		outputTokens: number,
		micros?: number
	): (usage?: SessionUsage, cost?: number) => void {
		const allowance = this.limits.micros?.();
		if (
			allowance !== undefined &&
			(this.unknownCost || this.costMicros + this.reservedMicros + (micros ?? 0) > allowance)
		) {
			this.exhausted = true;
			this.monthStopped = true;
			throw new Error('Monthly cost ceiling reached before model invocation.');
		}
		if (this.synthesisOnly) {
			const charge = this.charge(micros);
			return (usage, cost) => {
				charge(usage, cost);
				if (!usage) return;
				this.usage.inputTokens += usage.inputTokens;
				this.usage.outputTokens += usage.outputTokens;
			};
		}
		const reservation = Math.ceil(inputTokens + outputTokens);
		const consumed = this.usage.inputTokens + this.usage.outputTokens + this.estimatedTokens;
		if (
			this.exhausted ||
			consumed + this.reservedTokens + reservation >
				(this.limits.tokens ?? Number.POSITIVE_INFINITY)
		) {
			this.exhausted = true;
			throw new Error('Execution token budget exhausted before model invocation.');
		}
		this.reservedTokens += reservation;
		const charge = this.charge(micros);
		let settled = false;
		return (usage, cost) => {
			if (settled) return;
			settled = true;
			charge(usage, cost);
			this.reservedTokens -= reservation;
			if (usage) {
				this.usage.inputTokens += usage.inputTokens;
				this.usage.outputTokens += usage.outputTokens;
			} else {
				this.unreportedModelCalls += 1;
				this.estimatedTokens += reservation;
			}
			if (
				this.usage.inputTokens + this.usage.outputTokens + this.estimatedTokens >=
				(this.limits.tokens ?? Number.POSITIVE_INFINITY)
			)
				this.exhausted = true;
		};
	}

	private charge(micros?: number): (usage?: SessionUsage, cost?: number) => void {
		this.reservedMicros += micros ?? 0;
		return (usage, cost) => {
			this.reservedMicros -= micros ?? 0;
			const spent = cost ?? (usage ? undefined : micros);
			if (spent === undefined) this.unknownCost = true;
			else this.costMicros += spent;
		};
	}
}
