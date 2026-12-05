import type { ModelInputSchema } from '@shared/model_types';
import { updateModelOptions } from './options';

export function exclusive(
	values: Readonly<Record<string, unknown>>,
	path: readonly string[],
	value: unknown,
	schema: ModelInputSchema | undefined
): Record<string, unknown> {
	let next = updateModelOptions(values, path, value);
	if (value === undefined || value === '') return next;
	const leaf = path.slice(1).reduce<ModelInputSchema | undefined>((item, key) => item?.properties?.[key], schema);
	const conflicts = [
		...(leaf?.conflicts ?? []),
		...(leaf?.oneOf?.find((choice) => Object.is(choice.const, value))?.conflicts ?? []),
	];
	for (const key of conflicts) if (key !== path[0]) next = updateModelOptions(next, [key], undefined);
	if (!schema?.exclusive || path.length !== 2 || value === true) return next;
	for (const key of Object.keys(schema.properties ?? {}))
		if (key !== path[1]) next = updateModelOptions(next, [path[0], key], undefined);
	return next;
}
