import { z } from 'zod';
import { getProfile } from '../../../profile';
import { tool } from '../tool';

export const getIdentityTool = tool({
	id: 'get_identity',
	category: 'bootstrap',
	name: 'Get identity',
	description: 'Get the assistant identity as markdown.',
	readOnly: true,
	inputSchema: z.object({}),
	execute: () => getProfile('IDENTITY.md'),
});
