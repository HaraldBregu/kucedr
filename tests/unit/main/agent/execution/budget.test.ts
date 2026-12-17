import { ExecutionBudget } from '../../../../../src/main/agent/execution/budget';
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
