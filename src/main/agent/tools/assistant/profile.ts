import { z } from 'zod';
import { getProfile, updateProfile } from '../../../profile';
import { tool } from '../tool';

const FILES = { identity: 'IDENTITY.md', soul: 'SOUL.md', user: 'USER.md' } as const;

export const profileTool = tool({
	id: 'profile',
	category: 'bootstrap',
	name: 'Profile',
	description:
		'Read or replace one profile as markdown: identity (the assistant: name, title, role, avatar, vibe), soul (the assistant tone, boundaries and interaction style) or user (the user: name, title, what to call them, pronouns, timezone, projects, preferences). Without content it returns the current markdown. With content it replaces the whole file, only when the user asks for the change: use bullet lines such as `- **Name:**` and `- **Title:**`, keep name, title and pronouns on separate lines, and include existing details that should remain. Add projects to the user profile only when the user explicitly wants them there; never infer them from workspace contents.',
	inputSchema: z.object({
		kind: z.enum(['identity', 'soul', 'user']),
		content: z
			.string()
			.trim()
			.min(1)
			.optional()
			.describe('The complete markdown file. It replaces the current file. Omit to read.'),
	}),
	execute: ({ kind, content }) =>
		content === undefined ? getProfile(FILES[kind]) : updateProfile(FILES[kind], content),
});
