import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { pluginVersionSchema } from '../../shared/plugin_manifest';

const text = z.string().trim().min(1);
const manifestSchema = z
	.object({
		title: text,
		description: text.max(1024),
		version: pluginVersionSchema,
		entry: z
			.string()
			.refine(
				(file) =>
					!file.startsWith('/') &&
					!file.includes('\\') &&
					file.split('/').every((part) => part !== '' && part !== '.' && part !== '..'),
				'entry must be a relative path'
			),
		hosts: z.array(text).min(1),
		carries: z.array(z.enum(['text'])).min(1),
		limits: z.object({ text: z.number().int().min(100).max(100_000) }).strict(),
		setup: z.url().refine((value) => value.startsWith('https://')).optional(),
		settings: z
			.object({
				inputSchema: z.object({
					type: z.literal('object'),
					properties: z.record(
						z.string(),
						z.looseObject({
							type: z.literal('string'),
							title: text,
							description: z.string().optional(),
							format: z.string().optional(),
						})
					),
					required: z.array(z.string()).optional(),
				}),
			})
			.strict()
			.optional(),
	})
	.strict();

export type ChannelManifest = z.infer<typeof manifestSchema> & { readonly directory: string };

/** Reads and validates `<plugin>/channels/manifest.json`. */
export function readChannel(directory: string): ChannelManifest {
	const parsed = manifestSchema.safeParse(JSON.parse(readFileSync(path.join(directory, 'manifest.json'), 'utf8')));
	if (!parsed.success) throw new Error(`channels/manifest.json: ${parsed.error.issues[0]?.message}`);
	const entry = path.join(directory, ...parsed.data.entry.split('/'));
	if (!existsSync(entry) || !statSync(entry).isFile())
		throw new Error(`channels: entry ${parsed.data.entry} does not exist.`);
	return { ...parsed.data, directory };
}
