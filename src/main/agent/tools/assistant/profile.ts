import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { getProfile, updateProfile } from '../../../profile';
import { agentLocation } from '../../../shared/agent_location';
import { BOOTSTRAP_FILE, IDENTITY_FILE, SOUL_FILE, USER_FILE } from '../../system/system_types';
import { profileStatus } from '../../system/system_profile_status';
import { tool } from '../tool';

const FILES = { identity: IDENTITY_FILE, soul: SOUL_FILE, user: USER_FILE } as const;

export const profileTool = tool({
	id: 'profile',
	category: 'bootstrap',
	name: 'Profile',
	description:
		'Read or replace one profile, or finish the one-time setup. kind is identity (the assistant: name, title, role, avatar, vibe), soul (the assistant tone, boundaries and interaction style) or user (the user: name, title, what to call them, pronouns, timezone, projects, preferences). action read returns the markdown of kind. action write replaces the whole file of kind with content, only when the user asks for the change: use bullet lines such as `- **Name:**` and `- **Title:**`, keep name, title and pronouns on separate lines, and carry over existing details that should remain. Add projects to the user profile only when the user explicitly wants them there, never from workspace contents. action complete finishes the bootstrap once identity, soul and user all have content.',
	inputSchema: z.object({
		action: z.enum(['read', 'write', 'complete']),
		kind: z.enum(['identity', 'soul', 'user']).optional().describe('Which profile. Required for read and write.'),
		content: z
			.string()
			.trim()
			.min(1)
			.optional()
			.describe('The complete markdown file for write. It replaces the current file.'),
	}),
	access: ({ action }) => (action === 'complete' ? { write: [path.join(agentLocation(), BOOTSTRAP_FILE)], managed: true } : {}),
	execute: async ({ action, kind, content }) => {
		if (action === 'complete') {
			const { missing } = await profileStatus();
			if (missing.length > 0) throw new Error(`Complete ${missing.map((name) => name.slice(0, -3).toLowerCase()).join(', ')} before finishing bootstrap.`);
			await fs.rm(path.join(path.resolve(agentLocation()), BOOTSTRAP_FILE), { force: true });
			return { completed: true };
		}
		if (!kind) throw new Error(`${action} needs kind.`);
		if (action === 'read') return getProfile(FILES[kind]);
		if (!content) throw new Error('write needs content.');
		return updateProfile(FILES[kind], content);
	},
});
