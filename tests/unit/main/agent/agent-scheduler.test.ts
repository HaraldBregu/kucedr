import { AgentRunScheduler } from '../../../../src/main/agent/agent_scheduler';

function deferred(): { promise: Promise<void>; resolve: () => void } {
	let resolve = () => {};
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

it('serializes runs for the same session', async () => {
	const scheduler = new AgentRunScheduler(3);
	const gate = deferred();
	const order: string[] = [];
	const first = scheduler.run('session-a', async () => {
		order.push('first:start');
		await gate.promise;
		order.push('first:end');
	});
	const second = scheduler.run('session-a', async () => {
		order.push('second:start');
	});

	await flush();
	expect(order).toEqual(['first:start']);
	gate.resolve();
	await Promise.all([first, second]);
	expect(order).toEqual(['first:start', 'first:end', 'second:start']);
});

it('allows three sessions concurrently and queues the fourth', async () => {
	const scheduler = new AgentRunScheduler(3);
	const gates = [deferred(), deferred(), deferred(), deferred()];
	let active = 0;
	let peak = 0;
	const started: number[] = [];
	const runs = gates.map((gate, index) =>
		scheduler.run(`session-${index}`, async () => {
			active += 1;
			peak = Math.max(peak, active);
			started.push(index);
			await gate.promise;
			active -= 1;
		})
	);

	await flush();
	expect(started).toEqual([0, 1, 2]);
	gates[0].resolve();
	await runs[0];
	await flush();
	expect(started).toEqual([0, 1, 2, 3]);
	for (const gate of gates.slice(1)) gate.resolve();
	await Promise.all(runs);
	expect(peak).toBe(3);
});

it('prioritizes queued UI work while preserving FIFO within a priority', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gate = deferred();
	const order: string[] = [];
	const blocker = scheduler.run('active', async () => {
		order.push('active');
		await gate.promise;
	});
	const normal = scheduler.run(
		'normal',
		async () => {
			order.push('normal');
		},
		{ priority: 'normal' }
	);
	const highOne = scheduler.run(
		'high-1',
		async () => {
			order.push('high-1');
		},
		{ priority: 'high' }
	);
	const highTwo = scheduler.run(
		'high-2',
		async () => {
			order.push('high-2');
		},
		{ priority: 'high' }
	);

	await flush();
	gate.resolve();
	await Promise.all([blocker, normal, highOne, highTwo]);
	expect(order).toEqual(['active', 'high-1', 'high-2', 'normal']);
});

it('runs the oldest lower-priority request after three higher-priority dequeues', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gate = deferred();
	const order: string[] = [];
	const blocker = scheduler.run('active', async () => {
		await gate.promise;
	});
	const low = scheduler.run(
		'low',
		async () => {
			order.push('low');
		},
		{ priority: 'low' }
	);
	const highs = Array.from({ length: 4 }, (_, index) =>
		scheduler.run(
			`high-${index}`,
			async () => {
				order.push(`high-${index}`);
			},
			{ priority: 'high' }
		)
	);

	gate.resolve();
	await Promise.all([blocker, low, ...highs]);
	expect(order).toEqual(['high-0', 'high-1', 'high-2', 'low', 'high-3']);
});

it('removes an aborted queued run without delaying the next run for that session', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gate = deferred();
	const controller = new AbortController();
	const order: string[] = [];
	const first = scheduler.run('session', async () => {
		order.push('first');
		await gate.promise;
	});
	const cancelled = scheduler.run(
		'session',
		async () => {
			order.push('cancelled');
		},
		{ signal: controller.signal }
	);
	const third = scheduler.run('session', async () => {
		order.push('third');
	});

	controller.abort(new Error('cancel queued'));
	await expect(cancelled).rejects.toThrow('cancel queued');
	gate.resolve();
	await Promise.all([first, third]);
	expect(order).toEqual(['first', 'third']);
});

it('releases the session key and global slot after failure', async () => {
	const scheduler = new AgentRunScheduler(1);
	const order: string[] = [];
	const failed = scheduler.run('session', async () => {
		order.push('failed');
		throw new Error('boom');
	});
	const next = scheduler.run('session', async () => {
		order.push('next');
	});

	await expect(failed).rejects.toThrow('boom');
	await next;
	expect(order).toEqual(['failed', 'next']);
});

it('gives runs on a coding agent slots of their own', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gates = [deferred(), deferred()];
	const started: string[] = [];
	const coding = scheduler.run('coding', async () => {
		started.push('coding');
		await gates[0].promise;
	}, { coding: true });
	const model = scheduler.run('model', async () => {
		started.push('model');
		await gates[1].promise;
	});
	const second = scheduler.run('coding-2', async () => void started.push('coding-2'), { coding: true });

	await flush();
	expect(started).toEqual(['coding', 'model']);
	gates[1].resolve();
	await model;
	await flush();
	expect(started).toEqual(['coding', 'model']);
	gates[0].resolve();
	await Promise.all([coding, second]);
	expect(started).toEqual(['coding', 'model', 'coding-2']);
});

it('lets a change to a chat through while every slot is taken, but not while that chat is at work', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gate = deferred();
	const order: string[] = [];
	const running = scheduler.run('busy', async () => {
		await gate.promise;
		order.push('busy');
	});
	await scheduler.run('other', async () => void order.push('rename other'), { free: true });
	const same = scheduler.run('busy', async () => void order.push('rename busy'), { free: true });

	await flush();
	expect(order).toEqual(['rename other']);
	gate.resolve();
	await Promise.all([running, same]);
	expect(order).toEqual(['rename other', 'busy', 'rename busy']);
});

it('starts a message of the user beside a background run that holds the last slot, and no second one', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gate = deferred();
	const started: string[] = [];
	const hold = (name: string) => async () => {
		started.push(name);
		await gate.promise;
	};
	const runs = [
		scheduler.run('task', hold('task'), { priority: 'low' }),
		scheduler.run('task-2', hold('task-2'), { priority: 'low' }),
		scheduler.run('chat', hold('chat'), { priority: 'high' }),
		scheduler.run('chat-2', hold('chat-2'), { priority: 'high' }),
	];

	await flush();
	expect(started).toEqual(['task', 'chat']);
	gate.resolve();
	await Promise.all(runs);
	expect(started).toHaveLength(4);
});

it('gives the slot of a run away until every answer it waits for is there', async () => {
	const scheduler = new AgentRunScheduler(1);
	const answers = [deferred(), deferred()];
	const done = deferred();
	const started: string[] = [];
	const asking = scheduler.run('asking', async () => {
		started.push('asking');
		await Promise.all(answers.map((answer) => scheduler.waiting('asking', answer.promise)));
		await done.promise;
	});
	const first = scheduler.run('first', async () => void started.push('first'));
	await first;
	answers[0].resolve();
	await flush();
	await scheduler.run('second', async () => void started.push('second'));

	answers[1].resolve();
	await flush();
	const third = scheduler.run('third', async () => void started.push('third'));
	await flush();
	expect(started).toEqual(['asking', 'first', 'second']);
	done.resolve();
	await Promise.all([asking, third]);
	expect(started).toEqual(['asking', 'first', 'second', 'third']);
});

it('gives the slot of a run away once it waits for the user', async () => {
	const scheduler = new AgentRunScheduler(1);
	const gate = deferred();
	const started: string[] = [];
	let resting = '';
	scheduler.rests = (key) => key === resting;
	const asking = scheduler.run('asking', async () => {
		started.push('asking');
		await gate.promise;
	});
	const next = scheduler.run('next', async () => void started.push('next'));
	await flush();
	expect(started).toEqual(['asking']);

	resting = 'asking';
	scheduler.pump();
	await next;
	expect(started).toEqual(['asking', 'next']);
	gate.resolve();
	await asking;
});

it('keeps every slot of the coding agents for the chats of the user, however many background tasks are at work on one', async () => {
	const scheduler = new AgentRunScheduler(1, 2);
	const gate = deferred();
	const started: string[] = [];
	const runs = (['low', 'low', 'high', 'high', 'high'] as const).map((priority, index) =>
		scheduler.run(
			`${priority}-${index}`,
			async () => {
				started.push(`${priority}-${index}`);
				await gate.promise;
			},
			{ priority, coding: true }
		)
	);
	await flush();
	expect(started).toEqual(['low-0', 'low-1', 'high-2', 'high-3']);
	gate.resolve();
	await Promise.all(runs);
	expect(started).toHaveLength(5);
});

it('starts nothing for a signal that is aborted already', async () => {
	const scheduler = new AgentRunScheduler(1);
	const task = jest.fn(async () => undefined);
	await expect(scheduler.run('session', task, { signal: AbortSignal.abort(new Error('gone')) })).rejects.toThrow('gone');
	expect(task).not.toHaveBeenCalled();
});
