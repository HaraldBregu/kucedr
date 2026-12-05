import { z } from 'zod';
import { getProfile } from '../../../profile';
import { tool } from '../tool';

export const getUserTool = tool({
	id: 'get_user',
	category: 'bootstrap',
	name: 'Get user',
	description: 'Get the user profile as markdown.',
	readOnly: true,
	inputSchema: z.object({}),
	execute: () => getProfile('USER.md'),
});
