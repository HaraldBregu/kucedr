import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = z.string().trim().min(1);

const manifestSchema = z
	.object({
		title: text,
		description: text.max(1024),
		author: text.optional(),
		setup: z.enum(['model', 'key']).optional(),
		providers: z.array(text).optional(),
		authentication: z.literal('oauth2').optional(),
		apiKeyUrl: z.url().refine((value) => value.startsWith('https://'), 'apiKeyUrl must be https').optional(),
		default: z.boolean().optional(),
		instructionFiles: z.array(text).optional(),
		metadata: z
			.object({
				version: text,
				entry: z
					.string()
					.refine(
						(file) =>
							!file.startsWith('/') &&
							!file.includes('\\') &&
							file.split('/').every((part) => part !== '' && part !== '.' && part !== '..'),
						'metadata.entry must be a relative path'
					),
			})
			.strict(),
	})
	.strict();

export type PluginAgentManifest = z.infer<typeof manifestSchema> & {
	/** The folder name. */
	readonly name: string;
	/** The absolute path of `metadata.entry`. */
	readonly entry: string;
};

/** Reads and validates `agents/<id>/manifest.json`. */
export function readPluginAgent(directory: string): PluginAgentManifest {
	const name = path.basename(directory);
	if (!ID.test(name)) throw new Error(`agents/${name} must be a kebab-case folder name.`);
	const parsed = manifestSchema.safeParse(JSON.parse(readFileSync(path.join(directory, 'manifest.json'), 'utf8')));
	if (!parsed.success) throw new Error(`agents/${name}/manifest.json: ${parsed.error.issues[0]?.message}`);
	const entry = path.join(directory, ...parsed.data.metadata.entry.split('/'));
	if (!existsSync(entry) || !statSync(entry).isFile())
		throw new Error(`agents/${name}: entry ${parsed.data.metadata.entry} does not exist.`);
	return { ...parsed.data, name, entry };
}
