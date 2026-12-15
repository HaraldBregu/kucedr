import type { JSONSchema, Tool } from '../../agent/types';
import type { BotSplit } from '../../../shared/bot_splits';

// One function of a main tool as a tool of its own: the parent's schema cut to the fields that function reads,
// its run, access, capability and Settings permission reused with the function's fixed values put back.
export function splitTool(parent: Tool, split: BotSplit): Tool {
	const properties = (parent.schema.properties ?? {}) as Record<string, unknown>;
	const fields = split.fields.filter((name) => name in properties);
	// The table says what each function needs; a parent field required only for its default, such as media's count, is not.
	const required = split.required.filter((name) => fields.includes(name));
	const whole = (input: unknown): Record<string, unknown> => ({ ...(input as Record<string, unknown>), ...split.fixed });
	const own = (input: Record<string, unknown>): Record<string, unknown> =>
		Object.fromEntries(Object.entries(input).filter(([key]) => !(key in split.fixed)));
	const { capability, access } = parent;
	// A function that only reads is read-only even when its tool is not, so it can run beside other reads.
	const effects = (typeof capability === 'function' ? capability({ ...split.fixed }) : capability)?.effects;
	return {
		id: split.id,
		category: parent.category,
		name: split.label,
		description: split.description,
		timeoutMs: parent.timeoutMs,
		maxOutputBytes: parent.maxOutputBytes,
		readOnly: parent.readOnly ?? (effects?.every((effect) => effect === 'read') || undefined),
		policy: parent.policy ?? { kind: 'builtin', id: parent.id },
		capability: typeof capability === 'function' ? (input) => capability(whole(input)) : capability,
		...(access ? { access: (input: Record<string, unknown>) => access(whole(input)) } : {}),
		schema: {
			type: 'object',
			properties: Object.fromEntries(fields.map((name) => [name, properties[name]])),
			...(required.length ? { required } : {}),
			additionalProperties: false,
		} satisfies JSONSchema,
		parseInput: (input) => own(parent.parseInput(whole(input))),
		run: (input, signal) => parent.run(whole(input), signal),
	};
}
