import { z } from 'zod';
import { getProfile } from '../../../profile';
import { tool } from '../tool';

export const getSoulTool = tool({
	id: 'get_soul',
	category: 'bootstrap',
	name: 'Get soul',
	description: 'Get the assistant personality and interaction style as markdown.',
	readOnly: true,
	inputSchema: z.object({}),
	execute: () => getProfile('SOUL.md'),
});
