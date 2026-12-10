import { z } from 'zod';
import { PERSONA_MODEL_KINDS, type PersonaManifest } from '../../shared/personas';

const range = /^(\*|(\^|~|>=|<=|>|<|=)?\d+(\.\d+){0,2})( +(\*|(\^|~|>=|<=|>|<|=)?\d+(\.\d+){0,2}))*$/;
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/);
const refs = {
	apps: z.array(id).max(32).optional(),
	modes: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64)).max(32).optional(),
	scripts: z.array(id).max(32).optional(),
	skills: z
		.array(z.strictObject({ id, version: z.string().regex(range).optional() }))
		.max(32)
		.optional(),
	mcp: z.array(id).max(32).optional(),
	models: z
		.array(
			z.strictObject({
				providerId: id,
				modelId: z.string().regex(/^[^\p{Cc}\s]{1,200}$/u),
				kind: z.enum(PERSONA_MODEL_KINDS).optional(),
				plugin: id.optional(),
			})
		)
		.max(16)
		.optional(),
};
const schema = z.strictObject({
	name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
	title: z.string().regex(/^[^\p{Cc}]{1,80}$/u),
	version: z.string().regex(/^\d+\.\d+\.\d+$/),
	description: z.string().regex(/^[^\p{Cc}]{0,280}$/u).optional(),
	requires: z.strictObject(refs).optional(),
	prefers: z.strictObject(refs).optional(),
	theme: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/).optional(),
	instructions: z.literal('instructions.md').optional(),
});

export function parseManifest(text: string): PersonaManifest {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		throw new Error('manifest.json is not valid JSON.');
	}
	const parsed = schema.safeParse(json);
	if (!parsed.success)
		throw new Error(
			parsed.error.issues
				.map((issue) => [issue.path.join('.'), issue.message].filter(Boolean).join(': '))
				.join('; ')
		);
	return parsed.data;
}
