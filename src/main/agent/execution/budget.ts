import { mainCall } from '../../../shared/main_call';
import type { SessionUsage, Tool } from '../types';
import { phrase } from '../../phrase';

export class ModelCallRefused extends Error {}
// Refused only while other calls of the run hold their reservations: it can go once one of them settles.
export class ModelCallBusy extends ModelCallRefused {}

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
	private readonly waiting = new Set<() => void>();
	exhausted = false;

	constructor(
		readonly limits: {
			tokens?: number;
			calls?: number;
			paid?: number;
			images?: boolean;
			output?: number;
			micros?: () => number | undefined;
		} = {},
		// The run this is a share of: what is spent here is spent there too, and its tokens, money and paid calls stay its own.
		private readonly owner?: ExecutionBudget
	) {}

	// One subagent's part of what is left, a tenth of the limits kept for the run itself, so one cannot use up its siblings'.
	share(parts: number): ExecutionBudget {
		const calls = this.limits.calls ?? 100;
		const output = this.limits.output ?? 2_000_000;
		return new ExecutionBudget(
			{
				calls: Math.max(1, Math.floor((calls - this.calls - calls / 10) / parts)),
				output: Math.max(1, Math.floor((output - this.outputBytes - output / 10) / parts)),
			},
			this
		);
	}

	wouldExceed(calls: Array<{ tool: Tool | undefined; input: Record<string, unknown> }>): boolean {
		if (this.synthesisOnly) return true;
		let total = this.calls;
		let paid = this.paidCalls;
		for (const { tool, input } of calls) {
			total += 1;
			paid += this.paid(tool, input);
		}
		return (
			this.exhausted ||
			total > (this.limits.calls ?? 100) ||
			paid > (this.limits.paid ?? 3) ||
			this.owner?.wouldExceed(calls) === true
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
		const refused = this.owner?.admit(tool, input);
		if (refused) {
			this.exhausted = true;
			return refused;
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
		const limit = this.limits.output ?? 2_000_000;
		// Calls that ran together can end past a share; only what fit in it counts against the run, so siblings keep theirs.
		const counted = Math.min(bytes, Math.max(0, limit - this.outputBytes));
		this.outputBytes += bytes;
		if (this.outputBytes >= limit) this.exhausted = true;
		this.owner?.observeOutput(counted);
	}

	// Calls still running are left out: they make a call wait for them, not ask for less.
	left(inputTokens: number): number {
		if (this.owner) return this.owner.left(inputTokens);
		const { inputTokens: read, outputTokens: written } = this.usage;
		return (this.limits.tokens ?? Number.POSITIVE_INFINITY) - read - written - this.estimatedTokens - Math.ceil(inputTokens);
	}

	// Ends when a call of the run settles, so one refused only for the calls still running can try again.
	settled(signal: AbortSignal): Promise<void> {
		if (this.owner) return this.owner.settled(signal);
		if (signal.aborted) return Promise.reject(signal.reason);
		return new Promise((resolve, reject) => {
			const done = (): void => {
				this.waiting.delete(done);
				signal.removeEventListener('abort', stop);
				resolve();
			};
			const stop = (): void => {
				this.waiting.delete(done);
				reject(signal.reason);
			};
			this.waiting.add(done);
			signal.addEventListener('abort', stop, { once: true });
		});
	}

	reserveModel(
		inputTokens: number,
		outputTokens: number,
		micros?: number
	): (usage?: SessionUsage, cost?: number) => void {
		if (this.owner) {
			if (this.exhausted && !this.synthesisOnly)
				throw new ModelCallRefused('Execution token budget exhausted before model invocation.');
			return this.owner.reserveModel(inputTokens, outputTokens, micros);
		}
		const allowance = this.limits.micros?.();
		if (allowance !== undefined && (this.unknownCost || this.costMicros + (micros ?? 0) > allowance)) {
			this.exhausted = true;
			this.monthStopped = true;
			throw new Error(phrase('monthCeilingReached'));
		}
		const reservation = Math.ceil(inputTokens + outputTokens);
		const consumed = this.usage.inputTokens + this.usage.outputTokens + this.estimatedTokens;
		const tokens = this.limits.tokens ?? Number.POSITIVE_INFINITY;
		if ((this.exhausted && !this.synthesisOnly) || consumed + reservation > tokens) {
			this.exhausted = true;
			throw new ModelCallRefused('Execution token budget exhausted before model invocation.');
		}
		// What is spent leaves room; only the calls still running fill it, so this one waits instead of ending the run.
		if (
			consumed + this.reservedTokens + reservation > tokens ||
			(allowance !== undefined && this.costMicros + this.reservedMicros + (micros ?? 0) > allowance)
		)
			throw new ModelCallBusy('Waiting for running model calls to settle.');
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
			for (const done of [...this.waiting]) done();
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
