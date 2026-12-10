import { z } from 'zod';
import { loadWebSearches } from '../../../models';
import { getSearchSettings, searchWeb } from '../../../search';
import { leaks } from '../../../shield/leaks';
import type { Tool } from '../../types';
import { tool } from '../tool';

type Engine = { id: string; name: string };

function searchWebTool(selected: string, engines: Engine[]): Tool {
	const choice: Record<string, z.ZodType> =
		engines.length > 1
			? {
					engine: z
						.enum(engines.map((engine) => engine.id) as [string, ...string[]])
						.optional()
						.describe(
							`Search engine to use, only when the user asks for one. Defaults to ${selected}. Available: ${engines.map((engine) => `${engine.id} (${engine.name})`).join(', ')}.`
						),
				}
			: {};
	return tool({
		id: 'search_web',
		category: 'web',
		name: 'Search web',
		description:
			'Search the web for current information with the configured search engine. Returns results with title, url and description. Use fetch_web_page to read a result.',
		readOnly: true,
		inputSchema: z.object({
			query: z.string().min(1).describe('Search query.'),
			count: z
				.number()
				.int()
				.min(1)
				.max(20)
				.optional()
				.describe('Number of results to return (default 5).'),
			...choice,
		}),
		execute: async ({ query, count, ...rest }, signal) => {
			if (leaks(query)) throw new Error('Blocked: the search contains a stored key or token.');
			const { engine } = rest as { engine?: string };
			return JSON.stringify(await searchWeb({ query, count, engine }, signal));
		},
	});
}

export function getSearchWebTools(): Tool[] {
	const { engineId, configured } = getSearchSettings();
	if (!engineId || !configured[engineId]) return [];
	const engines = loadWebSearches()
		.map((service) => ({ id: `${service.provider.id}/${service.id}`, name: `${service.provider.name} ${service.name}` }))
		.filter((engine) => configured[engine.id]);
	return [searchWebTool(engineId, engines)];
}
