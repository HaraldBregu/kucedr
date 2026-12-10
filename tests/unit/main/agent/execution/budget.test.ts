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

it('allows the reserved synthesis turn after token exhaustion', () => {
	const budget = new ExecutionBudget({ tokens: 1 });
	budget.reserveModel(1, 0)({ inputTokens: 1, outputTokens: 0 });
	expect(budget.exhausted).toBe(true);

	budget.allowSynthesis();
	expect(() => budget.reserveModel(100, 100)).not.toThrow();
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
