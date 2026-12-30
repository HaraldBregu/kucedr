import { ExecutionBudget, ModelCallBusy, ModelCallRefused } from '../../../../../src/main/agent/execution/budget';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';

it('reserves one no-tool synthesis turn after delegated work exhausts output', () => {
	const budget = new ExecutionBudget({ output: 1 });
	const tool = jsonTool({
		id: 'read',
		name: 'Read',
		description: 'read',
		schema: { type: 'object' },
		execute: () => undefined,
	});

	budget.observeOutput(1);
	expect(budget.exhausted).toBe(true);

	budget.allowSynthesis();
	expect(budget.exhausted).toBe(false);
	expect(budget.wouldExceed([{ tool, input: {} }])).toBe(true);
	expect(budget.admit(tool, {})).toBe('Execution budget exhausted; this action was not executed.');
});

describe('token ceiling', () => {
	const refusal = 'Execution token budget exhausted before model invocation.';

	it('refuses the synthesis turn after token exhaustion', () => {
		const budget = new ExecutionBudget({ tokens: 100 });
		budget.reserveModel(60, 40)({ inputTokens: 60, outputTokens: 40 });
		expect(budget.exhausted).toBe(true);

		budget.allowSynthesis();
		expect(() => budget.reserveModel(200, 100)).toThrow(refusal);
		expect(budget.exhausted).toBe(true);
		expect(budget.usage).toEqual({ inputTokens: 60, outputTokens: 40 });
	});

	it('lets a synthesis turn use exactly what is left and nothing more', () => {
		const fits = new ExecutionBudget({ tokens: 100 });
		fits.reserveModel(30, 20)({ inputTokens: 30, outputTokens: 20 });
		fits.allowSynthesis();
		fits.reserveModel(30, 20)({ inputTokens: 30, outputTokens: 20 });
		expect(fits.usage).toEqual({ inputTokens: 60, outputTokens: 40 });
		expect(() => fits.reserveModel(1, 0)).toThrow(refusal);

		const over = new ExecutionBudget({ tokens: 100 });
		over.reserveModel(30, 20)({ inputTokens: 30, outputTokens: 20 });
		over.allowSynthesis();
		expect(() => over.reserveModel(30, 21)).toThrow(refusal);
	});

	it('counts each retry of the synthesis turn', () => {
		const budget = new ExecutionBudget({ tokens: 100 });
		budget.allowSynthesis();
		budget.reserveModel(20, 20)({ inputTokens: 20, outputTokens: 20 });
		budget.reserveModel(20, 20)({ inputTokens: 20, outputTokens: 20 });
		expect(() => budget.reserveModel(20, 20)).toThrow(refusal);
	});

	it('counts a synthesis turn without reported usage at its reservation', () => {
		const budget = new ExecutionBudget({ tokens: 100 });
		budget.allowSynthesis();
		budget.reserveModel(40, 20)();
		expect(budget.estimatedTokens).toBe(60);
		expect(budget.unreportedModelCalls).toBe(1);
		expect(() => budget.reserveModel(40, 20)).toThrow(refusal);
	});

	it('never refuses the synthesis turn of a run without a token ceiling', () => {
		const budget = new ExecutionBudget({ output: 1 });
		budget.observeOutput(1);
		budget.allowSynthesis();
		budget.admit(undefined, {});
		expect(budget.exhausted).toBe(true);
		expect(() => budget.reserveModel(1_000_000_000, 1_000_000_000)()).not.toThrow();
		expect(() => budget.reserveModel(1_000_000_000, 1_000_000_000)).not.toThrow();
	});

	it('stays apart from the monthly cost ceiling', () => {
		const tokens = new ExecutionBudget({ tokens: 100, micros: () => 1_000 });
		expect(() => tokens.reserveModel(200, 100, 1)).toThrow(refusal);
		expect(tokens.monthStopped).toBe(false);

		const month = new ExecutionBudget({ tokens: 100, micros: () => 1_000 });
		expect(() => month.reserveModel(10, 10, 1_001)).toThrow('Monthly cost ceiling');
		expect(month.monthStopped).toBe(true);

		const unlimited = new ExecutionBudget({ micros: () => 1_000 });
		unlimited.allowSynthesis();
		expect(() => unlimited.reserveModel(1_000_000, 1_000_000, 10)).not.toThrow();
	});
});

describe('monthly cost ceiling', () => {
	it('lets a run that fits make every call', () => {
		const budget = new ExecutionBudget({ micros: () => 1_000 });
		budget.reserveModel(10, 10, 400)({ inputTokens: 10, outputTokens: 5 }, 300);
		budget.reserveModel(10, 10, 400)({ inputTokens: 10, outputTokens: 5 }, 300);
		expect(budget.costMicros).toBe(600);
		expect(budget.monthStopped).toBe(false);
	});

	it('stops before the call that could cross the ceiling', () => {
		const budget = new ExecutionBudget({ micros: () => 1_000 });
		budget.reserveModel(10, 10, 400)({ inputTokens: 10, outputTokens: 5 }, 300);
		budget.reserveModel(10, 10, 400)({ inputTokens: 10, outputTokens: 5 }, 300);
		expect(() => budget.reserveModel(10, 10, 401)).toThrow('Monthly cost ceiling');
		expect(budget.monthStopped).toBe(true);
		budget.allowSynthesis();
		expect(() => budget.reserveModel(10, 10, 401)).toThrow('Monthly cost ceiling');
	});

	it('stops after a call of unknown cost and charges a failed call its reserve', () => {
		const unknown = new ExecutionBudget({ micros: () => 1_000 });
		unknown.reserveModel(10, 10, 100)({ inputTokens: 10, outputTokens: 5 });
		expect(unknown.unknownCost).toBe(true);
		expect(() => unknown.reserveModel(10, 10, 0)).toThrow('Monthly cost ceiling');

		const failed = new ExecutionBudget({ micros: () => 1_000 });
		failed.reserveModel(10, 10, 600)();
		expect(failed.costMicros).toBe(600);
		expect(() => failed.reserveModel(10, 10, 600)).toThrow('Monthly cost ceiling');
	});
});

describe('a share of a run for a subagent', () => {
	const read = jsonTool({ id: 'read', name: 'Read', description: 'read', schema: { type: 'object' }, execute: () => undefined });
	const video = jsonTool({ id: 'video', name: 'Video', description: 'video', capability: { effects: ['paid'] }, schema: { type: 'object' }, execute: () => undefined });
	const spend = (budget: ExecutionBudget, calls: number): number => {
		let done = 0;
		while (done < calls && budget.admit(read, {}) === undefined) done += 1;
		return done;
	};

	it('leaves its siblings their part and the run itself a tenth', () => {
		const run = new ExecutionBudget({ calls: 100 });
		const shares = [run.share(3), run.share(3), run.share(3)];
		expect(shares.map((share) => spend(share, 1_000))).toEqual([30, 30, 30]);
		expect(run.calls).toBe(90);
		expect(spend(run, 1_000)).toBe(10);
	});

	it('is cut from what the run has left, and is never nothing', () => {
		const run = new ExecutionBudget({ calls: 20 });
		spend(run, 10);
		expect(run.share(2).callsLeft()).toBe(4);
		spend(run, 9);
		expect(run.share(3).callsLeft()).toBe(1);
	});

	it('gets no call the run itself has no room for', () => {
		const run = new ExecutionBudget({ calls: 10 });
		const share = run.share(1);
		spend(run, 10);
		expect(share.wouldExceed([{ tool: read, input: {} }])).toBe(true);
		expect(share.admit(read, {})).toMatch(/exhausted/);
		expect(share.exhausted).toBe(true);
		expect(share.calls).toBe(0);
	});

	it('takes the paid calls of the run and not three of its own', () => {
		const run = new ExecutionBudget({ paid: 3 });
		const [one, two] = [run.share(2), run.share(2)];
		expect(one.admit(video, { count: 2 })).toBeUndefined();
		expect(two.admit(video, { count: 2 })).toMatch(/exhausted/);
		expect(run.paidCalls).toBe(2);
	});

	it('counts the output that fit in it against the run, not what went past it', () => {
		const run = new ExecutionBudget({ output: 1_000 });
		const share = run.share(2);
		share.observeOutput(5_000);
		expect(share.exhausted).toBe(true);
		expect(run.outputBytes).toBe(450);
		expect(run.exhausted).toBe(false);
		run.observeOutput(550);
		expect(run.exhausted).toBe(true);
	});

	it('spends the tokens and the money of the run', () => {
		const run = new ExecutionBudget({ tokens: 100, micros: () => 1_000 });
		const share = run.share(2);
		share.reserveModel(30, 20, 400)({ inputTokens: 30, outputTokens: 20 }, 400);
		expect(run.usage).toEqual({ inputTokens: 30, outputTokens: 20 });
		expect(run.costMicros).toBe(400);
		expect(share.left(10)).toBe(40);
		expect(() => run.share(2).reserveModel(40, 11, 1)).toThrow('budget exhausted');
		expect(() => new ExecutionBudget({ micros: () => 1_000 }).share(1).reserveModel(1, 1, 1_001)).toThrow('Monthly cost ceiling');
	});

	it('gets no model call once it used itself up, but for its last answer', () => {
		const run = new ExecutionBudget({ tokens: 1_000 });
		const share = run.share(1);
		share.exhausted = true;
		expect(() => share.reserveModel(1, 1)).toThrow('budget exhausted');
		share.allowSynthesis();
		expect(() => share.reserveModel(1, 1)).not.toThrow();
	});
});

describe('calls that run at the same time', () => {
	it('wait for room the others only hold for now, and are refused where it is spent', async () => {
		const run = new ExecutionBudget({ tokens: 100 });
		const first = run.reserveModel(40, 20);
		expect(() => run.reserveModel(30, 20)).toThrow(ModelCallBusy);
		expect(run.exhausted).toBe(false);
		let waited = false;
		const room = run.share(1).settled(new AbortController().signal).then(() => (waited = true));
		await Promise.resolve();
		expect(waited).toBe(false);
		first({ inputTokens: 40, outputTokens: 5 });
		await room;
		run.reserveModel(30, 20)({ inputTokens: 30, outputTokens: 20 });
		expect(() => run.reserveModel(4, 2)).toThrow(ModelCallRefused);
		expect(run.exhausted).toBe(true);
	});

	it('wait for money the others hold the same way', () => {
		const run = new ExecutionBudget({ micros: () => 1_000 });
		const first = run.reserveModel(1, 1, 700);
		expect(() => run.reserveModel(1, 1, 400)).toThrow(ModelCallBusy);
		expect(run.monthStopped).toBe(false);
		first({ inputTokens: 1, outputTokens: 1 }, 100);
		expect(() => run.reserveModel(1, 1, 400)).not.toThrow();
	});

	it('stop waiting when the run is stopped, and are counted once', async () => {
		const run = new ExecutionBudget({ tokens: 100 });
		const settle = run.reserveModel(60, 0);
		const controller = new AbortController();
		const room = run.settled(controller.signal);
		controller.abort(new Error('stopped'));
		await expect(room).rejects.toThrow('stopped');
		await expect(run.settled(controller.signal)).rejects.toThrow('stopped');
		settle({ inputTokens: 60, outputTokens: 0 });
		settle({ inputTokens: 60, outputTokens: 0 });
		expect(run.usage.inputTokens).toBe(60);
		expect(run.left(0)).toBe(40);
	});
});

it('lets images through without counting them, unless the run caps them too', () => {
	const media = jsonTool({ id: 'media', name: 'Media', description: 'media', capability: { effects: ['paid'] }, schema: { type: 'object' }, execute: () => undefined });
	const free = new ExecutionBudget({ paid: 1 });
	for (let index = 0; index < 5; index += 1) expect(free.admit(media, { kind: 'image' })).toBeUndefined();
	expect(free.paidCalls).toBe(0);
	expect(free.admit(media, { kind: 'video' })).toBeUndefined();
	expect(free.admit(media, { kind: 'video' })).toMatch(/exhausted/);
	const capped = new ExecutionBudget({ paid: 1, images: true });
	expect(capped.admit(media, { kind: 'image' })).toBeUndefined();
	expect(capped.admit(media, { kind: 'image' })).toMatch(/exhausted/);
});
