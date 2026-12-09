import { z } from 'zod';
import type { SpecialistManifest } from '../../shared/specialists';

const range = /^(\*|(\^|~|>=|<=|>|<|=)?\d+(\.\d+){0,2})( +(\*|(\^|~|>=|<=|>|<|=)?\d+(\.\d+){0,2}))*$/;
const tools = z.array(z.string().regex(/^[A-Za-z0-9_.:-]{1,128}$/)).max(128);
const schema = z.strictObject({
	name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
	title: z.string().regex(/^[^\p{Cc}]{1,80}$/u),
	version: z.string().regex(/^\d+\.\d+\.\d+$/),
	description: z.string().regex(/^[^\p{Cc}]{0,280}$/u).optional(),
	requires: z
		.strictObject({
			skills: z
				.array(
					z.strictObject({
						id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/),
						version: z.string().regex(range).optional(),
					})
				)
				.max(32)
				.optional(),
			tools: z.strictObject({ allow: tools.optional(), deny: tools.optional() }).optional(),
			mcp: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)).max(32).optional(),
		})
		.optional(),
	model: z
		.strictObject({
			providerId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/),
			modelId: z.string().regex(/^[^\p{Cc}\s]{1,200}$/u),
		})
		.optional(),
	modes: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64)).max(32).optional(),
	instructions: z.literal('instructions.md').optional(),
});

export function parseManifest(text: string): SpecialistManifest {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		throw new Error('specialist.json is not valid JSON.');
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
