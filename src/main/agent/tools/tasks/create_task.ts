import { createTask } from '../../../tasks';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';
import { z } from 'zod';
import { createTaskRequestSchema } from './schema';
import { taskAccess } from './access';

export const createTaskTool = tool({
	id: 'create_task',
	category: 'task',
	name: 'Create task',
	description:
		'Create and persist a reusable background agent task with a name, an instruction prompt, and optional description and cron schedule. Use when the user asks to create, schedule, automate, or regularly repeat work. New tasks are deliberately saved disabled and with no tools; only the user can choose their tools and enable them, in Settings > Tasks.',
	inputSchema: z.object({
		request: createTaskRequestSchema.describe(
			'The persistent task definition, including what the background agent should do and, when requested, its cron schedule.'
		),
	}),
	access: taskAccess,
	execute: ({ request }) => {
		const scope = executionScope.getStore();
		return createTask({
			...request,
			toolsAllow: [],
			enabled: false,
			...(scope?.source === 'interactive' ? { originChatId: scope.sessionId } : {}),
		});
	},
});
