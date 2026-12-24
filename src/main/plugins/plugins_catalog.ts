import { z } from 'zod';
import { pluginVersionSchema } from '../../shared/plugin_manifest';
import { PLUGIN_KINDS, type CatalogPlugin, type PluginKind } from '../../shared/plugin_types';
import { phrase } from '../phrase';

export const PLUGINS_CATALOG_URL =
	'https://raw.githubusercontent.com/Kucedr/plugins-registry/main/index.json';

const githubRepository = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;
const registrySchema = z.object({
	version: z.literal(1),
	plugins: z.array(
		z.object({
			id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
			description: z.string(),
			repository: z.string(),
			path: z
				.string()
				.regex(/^(?!\.\.?(\/|$))[^/\s]+(\/(?!\.\.?(\/|$))[^/\s]+)*$/)
				.optional(),
			ref: z.string().min(1),
			/** `sha512-` plus the base64 SHA-512 of the release asset, pinned when the index is built. */
			integrity: z
				.string()
				.regex(/^sha512-[A-Za-z0-9+/]{86}==$/)
				.optional(),
			tags: z.array(z.string()).default([]),
			/** The kinds of contribution the release asset holds, listed when the index is built. */
			contains: z.array(z.string()).default([]),
		})
	),
});
const manifestSchema = z.object({
	title: z.string().min(1),
	version: pluginVersionSchema,
	author: z.string().min(1),
	website: z.url().refine((value) => value.startsWith('https://')).optional(),
	categories: z.array(z.string()).optional(),
	minAppVersion: pluginVersionSchema.optional(),
	icon: z.string().regex(/^[\w-]+\.(?:png|svg|jpe?g|webp)$/).optional(),
	iconDark: z.string().regex(/^[\w-]+\.(?:png|svg|jpe?g|webp)$/).optional(),
});

async function readEntry(
	entry: z.infer<typeof registrySchema>['plugins'][number]
): Promise<CatalogPlugin | undefined> {
	const match = githubRepository.exec(entry.repository);
	if (!match) return undefined;
	const [, owner, repo] = match;
	const ref = encodeURIComponent(entry.ref);
	const base = `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${entry.path ? `${entry.path}/` : ''}`;
	const response = await fetch(`${base}manifest.json`).catch(() => undefined);
	if (!response?.ok) return undefined;
	const manifest = manifestSchema.safeParse(await response.json().catch(() => undefined));
	if (!manifest.success) return undefined;
	const { icon, iconDark, categories, ...rest } = manifest.data;
	return {
		...rest,
		id: entry.id,
		description: entry.description,
		categories: categories ?? entry.tags,
		...(icon && { icon: `${base}assets/${icon}` }),
		...(iconDark && { iconDark: `${base}assets/${iconDark}` }),
		url: `https://github.com/${owner}/${repo}/releases/download/${ref}/${entry.id}-${rest.version}.tgz`,
		...(entry.integrity && { integrity: entry.integrity }),
		contains: entry.contains.filter((kind): kind is PluginKind =>
			(PLUGIN_KINDS as readonly string[]).includes(kind)
		),
	};
}

// ponytail: GitHub-hosted plugins only (built release asset per tag); add other hosts when one is registered
export async function listCatalog(): Promise<CatalogPlugin[]> {
	const response = await fetch(PLUGINS_CATALOG_URL);
	if (!response.ok) throw new Error(phrase('catalogStatus', { status: response.status }));
	const parsed = registrySchema.safeParse(await response.json());
	if (!parsed.success) throw new Error(phrase('catalogInvalid'));
	const plugins = await Promise.all(parsed.data.plugins.map(readEntry));
	return plugins.filter((plugin) => plugin !== undefined);
}
