import { profileSchema, updateProfile } from '../../../profile';
import { tool } from '../tool';

export const updateIdentityTool = tool({
	id: 'update_identity',
	category: 'bootstrap',
	name: 'Update identity',
	description: 'Replace the assistant identity markdown. Use bullet lines such as `- **Name:**`, `- **Title:**`, `- **Role:**`, `- **Avatar:**` and `- **Vibe:**`, keeping name and title on separate lines. Include any existing details that should remain.',
	inputSchema: profileSchema,
	execute: ({ content }) => updateProfile('IDENTITY.md', content),
});
