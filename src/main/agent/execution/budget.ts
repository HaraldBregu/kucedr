import { mainCall } from '../../../shared/main_call';
import type { SessionUsage, Tool } from '../types';
import { phrase } from '../../phrase';

export class ModelCallRefused extends Error {}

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
			images?: boolean;
			output?: number;
			micros?: () => number | undefined;
		} = {}
	) {}

	wouldExceed(calls: Array<{ tool: Tool | undefined; input: Record<string, unknown> }>): boolean {
		if (this.synthesisOnly) return true;
		let total = this.calls;
		let paid = this.paidCalls;
		for (const { tool, input } of calls) {
			total += 1;
			paid += this.paid(tool, input);
		}
		return (
			this.exhausted || total > (this.limits.calls ?? 100) || paid > (this.limits.paid ?? 3)
		);
	}

	admit(tool: Tool | undefined, input: Record<string, unknown>): string | undefined {
		const paid = this.paid(tool, input);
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

	// Images are not capped per run unless the limits say so; video, sound and other paid calls are.
	private paid(tool: Tool | undefined, input: Record<string, unknown>): number {
		const main = mainCall(tool?.id ?? '', input);
		if (!this.limits.images && main.name === 'media' && main.input.kind === 'image') return 0;
		const capability =
			typeof tool?.capability === 'function' ? tool.capability(input) : tool?.capability;
		if (!capability?.effects.includes('paid')) return 0;
		return typeof input.count === 'number' ? input.count : 1;
	}

	callsLeft(): number {
		return (this.limits.calls ?? 100) - this.calls;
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

	left(inputTokens: number): number {
		const { inputTokens: read, outputTokens: written } = this.usage;
		return (this.limits.tokens ?? Number.POSITIVE_INFINITY) - read - written - this.estimatedTokens - this.reservedTokens - Math.ceil(inputTokens);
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
			throw new Error(phrase('monthCeilingReached'));
		}
		const reservation = Math.ceil(inputTokens + outputTokens);
		const consumed = this.usage.inputTokens + this.usage.outputTokens + this.estimatedTokens;
		if (
			(this.exhausted && !this.synthesisOnly) ||
			consumed + this.reservedTokens + reservation >
				(this.limits.tokens ?? Number.POSITIVE_INFINITY)
		) {
			this.exhausted = true;
			throw new ModelCallRefused('Execution token budget exhausted before model invocation.');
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
