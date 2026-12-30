import { shorten } from '../../../../../src/main/coding/agents/shorten';

type Prepare = ReturnType<typeof shorten>;
type Context = Parameters<Prepare>[0];

let count = 0;
const message = (role: string, ...content: object[]): object => ({ id: `m${(count += 1)}`, role, content, createdAt: 0 });
const text = (words: string): object => ({ type: 'text', text: words });
const call = (id: string): object => message('assistant', text(`I look ${id}.`), { type: 'tool-call', toolCallId: id, toolName: 'read', input: {} });
const result = (id: string, output: string): object => message('tool', { type: 'tool-result', toolCallId: id, toolName: 'read', output });
const prepare = (of: Prepare, messages: object[], more: object = {}): { role: string; content: { text?: string; output?: string }[] }[] | undefined =>
	(of({ messages, ...more } as unknown as Context) as { messages: never } | undefined)?.messages;

it('leaves a conversation that fits as it is', () => {
	expect(prepare(shorten(10_000), [message('user', text('Hi')), call('a'), result('a', 'short')])).toBeUndefined();
});

it('takes away old tool work and keeps the task, what was said and a whole last step', () => {
	const messages = [message('user', text('Build the shop')), call('a'), result('a', 'x'.repeat(4000)), call('b'), result('b', 'last')];
	const kept = prepare(shorten(1000), messages)!;
	expect(kept[0].content[0].text).toContain('was shortened to fit');
	expect(kept.slice(1).map(({ role }) => role)).toEqual(['user', 'assistant', 'assistant', 'tool']);
	expect(kept[1].content).toEqual([text('Build the shop')]);
	expect(kept[2].content).toEqual([text('I look a.')]);
	expect(kept.slice(-2)).toEqual(messages.slice(-2));
	expect(JSON.stringify(kept)).not.toContain('xxxx');
});

it('cuts the middle of a last result that alone is too long, and cuts it the same way again', () => {
	const of = shorten(1000);
	const messages = [message('user', text('Read it')), call('a'), result('a', `start${'x'.repeat(8000)}end`)];
	const kept = prepare(of, messages)!;
	const { output } = kept.at(-1)!.content[0];
	expect(output!.length).toBeLessThan(1500);
	expect(output).toMatch(/^"start[\s\S]*was left out to fit[\s\S]*end"$/);
	expect(kept.at(-2)).toEqual(messages[1]);
	const later = prepare(of, [...messages, message('assistant', text('Done.'))], { previousRequestInputTokens: 100 })!;
	expect(later.at(-2)!.content[0].output).toBe(output);
});

it('shortens a conversation the model refused, whatever its size', () => {
	const messages = [message('user', text('Go')), call('a'), result('a', 'x'.repeat(300)), call('b'), result('b', 'y')];
	expect(prepare(shorten(100_000), messages)).toBeUndefined();
	expect(prepare(shorten(100_000), messages, { overflowRecovery: true })).toBeDefined();
	expect(prepare(shorten(1000), messages, { previousRequestInputTokens: 900 })).toBeDefined();
});
