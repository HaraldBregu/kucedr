import { z } from 'zod';
import { tool } from '../../agent/tools/tool';
import { settings } from '../../agent/tools/application/settings';

export const settingsTool = tool({
	id: 'settings',
	category: 'system',
	name: 'Settings',
	description:
		'Returns the current application settings, read-only: theme, language, font, chat text size, zoom, tray, keep awake, notifications, sound feedback, computer use, agent messaging and update channel.',
	inputSchema: z.object({}),
	readOnly: true,
	policy: { kind: 'builtin', id: 'application' },
	execute: () => settings(),
});
