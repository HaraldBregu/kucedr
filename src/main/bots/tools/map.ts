import { z } from 'zod';
import { tool } from '../../agent/tools/tool';
import { map } from '../../agent/tools/application/map';

export const mapTool = tool({
	id: 'show_map',
	category: 'system',
	name: 'Show map',
	description:
		'Opens OpenStreetMap in the browser pane beside the chat, centred on latitude and longitude at zoom, with a marker on that point when marker is true. Use coordinates from a reliable source, never guessed.',
	inputSchema: z.object({
		latitude: z.number().min(-90).max(90).describe('Centre latitude in degrees.'),
		longitude: z.number().min(-180).max(180).describe('Centre longitude in degrees.'),
		zoom: z.number().int().min(0).max(19).optional().describe('Zoom level 0-19, default 13. About 4 for a country, 11 for a city, 15 for a street.'),
		marker: z.boolean().optional().describe('Show a marker on the centre point. Default false.'),
	}),
	policy: { kind: 'builtin', id: 'application' },
	execute: (input, signal) => map(input, signal),
});
