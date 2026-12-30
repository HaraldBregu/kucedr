import { exclusive } from '../../../src/renderer/src/lib/exclusive';
import type { ModelInputSchema } from '../../../src/shared/model_types';

globalThis.structuredClone ??= (value) => JSON.parse(JSON.stringify(value));

const schema = (value: object): ModelInputSchema => value as ModelInputSchema;

it('takes out the options that a new one rules out', () => {
	const temperature = schema({ type: 'number', conflicts: ['top_p'] });
	expect(exclusive({ top_p: 0.9, seed: 1 }, ['temperature'], 0.2, temperature)).toEqual({ temperature: 0.2, seed: 1 });
});

it('takes out only what the picked choice rules out', () => {
	const thinking = schema({ type: 'object', properties: { type: { type: 'string', oneOf: [{ const: 'enabled', conflicts: ['temperature'] }, { const: 'disabled' }] } } });
	expect(exclusive({ temperature: 1 }, ['thinking', 'type'], 'enabled', thinking)).toEqual({ thinking: { type: 'enabled' } });
	expect(exclusive({ temperature: 1 }, ['thinking', 'type'], 'disabled', thinking)).toEqual({ temperature: 1, thinking: { type: 'disabled' } });
});

it('keeps one of the fields of an exclusive group', () => {
	const reasoning = schema({ type: 'object', exclusive: true, properties: { effort: { type: 'string' }, max_tokens: { type: 'integer' }, enabled: { type: 'boolean' } } });
	expect(exclusive({ reasoning: { effort: 'high', enabled: true } }, ['reasoning', 'max_tokens'], 2000, reasoning)).toEqual({ reasoning: { max_tokens: 2000 } });
	expect(exclusive({ reasoning: { effort: 'high' } }, ['reasoning', 'enabled'], true, reasoning)).toEqual({ reasoning: { effort: 'high', enabled: true } });
});

it('removes nothing else when an option is cleared, and leaves no empty group behind', () => {
	const temperature = schema({ type: 'number', conflicts: ['top_p'] });
	expect(exclusive({ temperature: 0.2, top_p: 0.9 }, ['temperature'], '', temperature)).toEqual({ top_p: 0.9 });
	expect(exclusive({ reasoning: { effort: 'high' }, seed: 1 }, ['reasoning', 'effort'], undefined, undefined)).toEqual({ seed: 1 });
});

it('does not change the saved options it is given', () => {
	const saved = { reasoning: { effort: 'high' } };
	exclusive(saved, ['reasoning', 'effort'], 'low', undefined);
	expect(saved).toEqual({ reasoning: { effort: 'high' } });
});
