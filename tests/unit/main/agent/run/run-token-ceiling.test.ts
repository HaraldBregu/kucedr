import { ExecutionBudget } from '../../../../../src/main/agent/execution/budget';
import { runModelTurn } from '../../../../../src/main/agent/runner/run_model_turn';
import type { ResolvedProvider } from '../../../../../src/shared/provider_types';
import type { RuntimeInput } from '../../../../../src/main/agent/types';

const signal = new AbortController().signal;

function turn(stream: jest.Mock, budget: ExecutionBudget): ReturnType<typeof runModelTurn> {
	return runModelTurn(
		{ runId: 'test', task: 'chat', message: 'hello' } as RuntimeInput,
		{ id: 'test', apiKey: '' } as ResolvedProvider,
		'model',
		'instructions',
		[{ role: 'user', content: 'hello' }],
		[],
		signal,
		{},
		{ stream },
		'',
		[],
		true,
		undefined,
		undefined,
		budget
	);
}

it('counts estimated tokens against the ceiling when the provider reports no usage', async () => {
	const stream = jest.fn(async function* () {
		yield { type: 'model_call_delta' as const, delta: 'A reply of some length.' };
		yield { type: 'model_call_end' as const, model: 'model' };
	});
	const budget = new ExecutionBudget({ tokens: 10_000_000 });
	const events = [];
	for await (const event of turn(stream, budget)) events.push(event);
	const context = events.find((event) => event.type === 'context_usage');
	if (context?.type !== 'context_usage') throw Error('Expected estimated input');

	expect(budget.usage.inputTokens).toBe(context.context.inputTokens);
	expect(budget.usage.inputTokens).toBeGreaterThan(0);
	expect(budget.usage.outputTokens).toBeGreaterThan(0);
});

it('does not call the model when the call could pass the ceiling', async () => {
	const stream = jest.fn();
	const budget = new ExecutionBudget({ tokens: 1 });
	const call = turn(stream, budget);

	await expect(
		(async () => {
			for await (const _event of call) continue;
		})()
	).rejects.toThrow('Execution token budget exhausted before model invocation.');
	expect(stream).not.toHaveBeenCalled();
	expect(budget.exhausted).toBe(true);
});
