import { profileSchema, updateProfile } from '../../../profile';
import { tool } from '../tool';

export const updateUserTool = tool({
	id: 'update_user',
	category: 'bootstrap',
	name: 'Update user',
	description: 'Replace the user profile markdown. Use bullet lines such as `- **Name:**`, `- **Title:**`, `- **What to call them:**`, `- **Pronouns:**`, `- **Timezone:**`, `- **Projects:**` and `- **Preferences:**`, keeping name, title, and pronouns on separate lines (for example, title "Sir", name "John", pronouns "he/they"). Include existing details that should remain. Add projects only when the user explicitly wants them in the profile; do not infer them from workspace contents.',
	inputSchema: profileSchema,
	execute: ({ content }) => updateProfile('USER.md', content),
});
