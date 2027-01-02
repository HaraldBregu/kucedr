import { phrase } from '../phrase';

export type AgentRunPriority = 'high' | 'normal' | 'low';

interface SchedulerOptions {
	priority?: AgentRunPriority;
	signal?: AbortSignal;
	coding?: boolean;
	free?: boolean;
}

interface QueuedRun<T> {
	key: string;
	coding: boolean;
	free: boolean;
	priority: AgentRunPriority;
	sequence: number;
	signal?: AbortSignal;
	task: () => Promise<T>;
	resolve: (value: T | PromiseLike<T>) => void;
	reject: (reason?: unknown) => void;
	onAbort?: () => void;
}

const PRIORITY_ORDER: Record<AgentRunPriority, number> = {
	high: 0,
	normal: 1,
	low: 2,
};

export class AgentRunScheduler {
	private readonly queue: QueuedRun<unknown>[] = [];
	// What is at work, by key.
	private readonly active = new Map<string, Pick<QueuedRun<unknown>, 'coding' | 'free' | 'priority'>>();
	private readonly waits = new Map<string, number>();
	// Whether a run waits for the user, with no time limit, and so takes no slot; pump starts the next once it does.
	rests: (key: string) => boolean = () => false;
	private sequence = 0;
	private higherPriorityDequeues = 0;

	// A coding agent works in a process of its own with no time limit, so its runs have slots of their own: long turns, or requests
	// nobody has answered yet, hold up no other chat. Those of background tasks take none from the user's chats.
	constructor(
		private readonly concurrency: number,
		private readonly codingConcurrency = concurrency
	) {}

	run<T>(key: string, task: () => Promise<T>, options: SchedulerOptions = {}): Promise<T> {
		return new Promise<T>((resolve, reject) => {
			if (options.signal?.aborted) {
				reject(options.signal.reason ?? new DOMException(phrase('runCancelled'), 'AbortError'));
				return;
			}
			const entry: QueuedRun<T> = {
				key,
				coding: options.coding === true,
				free: options.free === true,
				priority: options.priority ?? 'normal',
				sequence: this.sequence++,
				signal: options.signal,
				task,
				resolve,
				reject,
			};
			if (options.signal) {
				entry.onAbort = () => {
					const index = this.queue.indexOf(entry as QueuedRun<unknown>);
					if (index === -1) return;
					this.queue.splice(index, 1);
					reject(options.signal?.reason ?? new DOMException(phrase('runCancelled'), 'AbortError'));
					this.pump();
				};
				options.signal.addEventListener('abort', entry.onAbort, { once: true });
			}
			this.queue.push(entry as QueuedRun<unknown>);
			this.pump();
		});
	}

	// A run gives its slot up while it waits for an answer, or for several at once: asking for one and giving it each take one.
	waiting<T>(key: string, answer: Promise<T>): Promise<T> {
		this.waits.set(key, (this.waits.get(key) ?? 0) + 1);
		this.pump();
		return answer.finally(() => {
			const left = this.waits.get(key)! - 1;
			if (left > 0) this.waits.set(key, left);
			else this.waits.delete(key);
		});
	}

	pump(): void {
		for (;;) {
			const entry = this.next();
			if (!entry) return;
			const index = this.queue.indexOf(entry);
			this.queue.splice(index, 1);
			if (entry.onAbort) entry.signal?.removeEventListener('abort', entry.onAbort);
			this.active.set(entry.key, entry);
			void Promise.resolve()
				.then(entry.task)
				.then(entry.resolve, entry.reject)
				.finally(() => {
					this.active.delete(entry.key);
					this.pump();
				});
		}
	}

	private full({ coding, free, priority }: QueuedRun<unknown>): boolean {
		if (free) return false;
		const taken = [...this.active].filter(
			([key, other]) =>
				!other.free &&
				other.coding === coding &&
				!this.waits.has(key) &&
				!this.rests(key) &&
				!(coding && priority === 'high' && other.priority === 'low')
		);
		const extra = priority === 'high' && taken.some(([, other]) => other.priority === 'low') ? 1 : 0;
		return taken.length >= (coding ? this.codingConcurrency : this.concurrency) + extra;
	}

	private next(): QueuedRun<unknown> | undefined {
		const ready = this.queue;
		const eligible = ready.filter(
			(entry, index) =>
				!this.active.has(entry.key) &&
				!this.full(entry) &&
				!ready.slice(0, index).some((candidate) => candidate.key === entry.key)
		);
		if (eligible.length === 0) return undefined;

		const highest = Math.min(...eligible.map((entry) => PRIORITY_ORDER[entry.priority]));
		const preferred = eligible
			.filter((entry) => PRIORITY_ORDER[entry.priority] === highest)
			.sort((left, right) => left.sequence - right.sequence);
		const lower = eligible
			.filter((entry) => PRIORITY_ORDER[entry.priority] > highest)
			.sort((left, right) => left.sequence - right.sequence);

		if (lower.length > 0 && this.higherPriorityDequeues >= 3) {
			this.higherPriorityDequeues = 0;
			return lower[0];
		}
		this.higherPriorityDequeues = lower.length > 0 ? this.higherPriorityDequeues + 1 : 0;
		return preferred[0];
	}
}
