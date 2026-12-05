import { z } from 'zod';
import { pluginVersionSchema } from '../../shared/plugin_manifest';
import type { CatalogPlugin } from '../../shared/plugin_types';

export const PLUGINS_CATALOG_URL =
	'https://raw.githubusercontent.com/Kucedr/plugins-register/main/index.json';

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
			ref: z.string().min(1).default('HEAD'),
			tags: z.array(z.string()).default([]),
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
		url: `https://codeload.github.com/${owner}/${repo}/tar.gz/${ref}`,
		path: entry.path,
		contains: [],
	};
}

// ponytail: GitHub-hosted plugins only (tarball via codeload); add a git clone path for other hosts when one is registered
export async function listCatalog(): Promise<CatalogPlugin[]> {
	const response = await fetch(PLUGINS_CATALOG_URL);
	if (!response.ok) throw new Error(`Unable to load the plugin catalog (HTTP ${response.status}).`);
	const parsed = registrySchema.safeParse(await response.json());
	if (!parsed.success) throw new Error('The plugin catalog is not valid.');
	const plugins = await Promise.all(parsed.data.plugins.map(readEntry));
	return plugins.filter((plugin) => plugin !== undefined);
}
