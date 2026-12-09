import { z } from 'zod';

const idSchema = z
	.string()
	.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Ids must use lowercase kebab-case.');
export const pluginVersionSchema = z
	.string()
	.regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/, 'Versions must be semver.');
const iconSchema = z
	.string()
	.regex(/^[\w-]+\.(?:png|svg|jpe?g|webp)$/, 'icon must be a png, svg, jpg, or webp file name.')
	.optional();
export const pluginCapabilitySchema = z.enum(['read', 'write', 'external', 'spend']);
export const pluginManifestSchema = z
	.object({
		schemaVersion: z.literal(5),
		id: idSchema,
		title: z.string().trim().min(1),
		version: pluginVersionSchema,
		description: z.string().trim().min(1),
		categories: z.array(z.string().trim().min(1)).optional(),
		author: z.string().trim().min(1),
		website: z.url().refine((value) => value.startsWith('https://')).optional(),
		minAppVersion: pluginVersionSchema.optional(),
		icon: iconSchema,
		iconDark: iconSchema,
		iconFullBleed: z.boolean().optional(),
		order: z.number().int().nonnegative().optional(),
		capabilities: z.array(pluginCapabilitySchema).min(1).max(4).optional(),
		// ponytail: provider services are checked by validateProviderManifest()
		authentication: z.unknown().optional(),
		apiKeyUrl: z.unknown().optional(),
		baseUrl: z.unknown().optional(),
		modelsUrl: z.unknown().optional(),
		modelUrl: z.unknown().optional(),
		icon_dark_url: z.unknown().optional(),
		icon_light_url: z.unknown().optional(),
		instructions: z.unknown().optional(),
		retention: z.string().trim().min(1).optional(),
		models: z.unknown().optional(),
		mcp_servers: z.unknown().optional(),
		vector_databases: z.unknown().optional(),
		web_search: z.unknown().optional(),
		storage: z.unknown().optional(),
		settings: z.object({
			inputSchema: z.object({
				type: z.literal('object'),
				properties: z.record(z.string(), z.looseObject({
					type: z.string(),
					title: z.string().optional(),
					description: z.string().optional(),
					format: z.string().optional(),
					pattern: z.string().optional(),
					examples: z.array(z.string()).optional(),
					errorMessage: z.string().optional(),
				})),
				required: z.array(z.string()).optional(),
			}),
		}).optional(),
	})
	.strict();

export type PluginManifest = z.infer<typeof pluginManifestSchema>;
