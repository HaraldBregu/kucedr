import { profileSchema, updateProfile } from '../../../profile';
import { tool } from '../tool';

export const updateSoulTool = tool({
	id: 'update_soul',
	category: 'bootstrap',
	name: 'Update soul',
	description: 'Replace the assistant soul markdown: tone, boundaries, and interaction style. Include existing details that should remain.',
	inputSchema: profileSchema,
	execute: ({ content }) => updateProfile('SOUL.md', content),
});
