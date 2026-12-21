import { z } from 'zod';
import { createTask, deleteTask, getTask, listTasks, runTaskNow, updateTask } from '../../../tasks';
import { taskStorePath } from '../../../tasks/tasks_store';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';

const requestSchema = z.object({
	name: z.string().trim().min(1).optional().describe('Short human-readable task name. Required to create.'),
	description: z.string().optional().describe('What the task is for.'),
	cronExpression: z
		.string()
		.optional()
		.describe('Five-field cron expression controlling recurring execution.'),
	prompt: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe('Complete instruction the background agent should execute. Required to create.'),
	enabled: z
		.literal(false)
		.optional()
		.describe('False to pause scheduled execution. Only the user can enable a task.'),
});

export const taskTool = tool({
	id: 'task',
	category: 'task',
	name: 'Task',
	description:
		'Manage persisted background tasks that run on a schedule or on demand. action list returns every task with its id, name, description, prompt, cron schedule and enabled state: call it first whenever a task is named but its id is not already known in the conversation. action create saves a new task from request (name and prompt required; description and cronExpression optional) when the user asks to create, schedule, automate or regularly repeat work; new tasks are deliberately saved disabled and with no tools, and only the user can choose their tools and enable them, in Settings > Tasks. action update changes task taskId with only the request fields the user asked to change; changing the prompt or schedule pauses the task until the user enables it again, and you cannot enable tasks. action delete permanently removes task taskId, only on an explicit deletion request. action run starts one immediate run of the enabled task taskId without changing it; disabled tasks cannot be run. Never use workspace files, profiles, skills, integrations or subagents as substitutes for task management.',
	inputSchema: z.object({
		action: z.enum(['list', 'create', 'update', 'delete', 'run']),
		taskId: z
			.string()
			.min(1)
			.optional()
			.describe('Exact task id from a create or list result. Required for update, delete and run.'),
		request: requestSchema
			.optional()
			.describe('The task fields: all of them to create, only the changed ones to update.'),
	}),
	access: ({ action }) => (action === 'list' ? {} : { write: [taskStorePath], managed: true }),
	execute: ({ action, taskId, request }) => {
		const scope = executionScope.getStore();
		if (scope?.profile === 'tasks' && action !== 'list')
			throw new Error('A scheduled task can only list tasks.');
		if (action === 'list') return listTasks();
		if (action === 'create') {
			if (!request?.name || !request.prompt) throw new Error('create needs request.name and request.prompt.');
			return createTask({
				...request,
				name: request.name,
				prompt: request.prompt,
				toolsAllow: [],
				enabled: false,
				...(scope?.source === 'interactive' ? { originChatId: scope.sessionId } : {}),
			});
		}
		if (!taskId) throw new Error(`${action} needs taskId; use action list to find it.`);
		if (action === 'delete') return void deleteTask(taskId);
		if (action === 'run') {
			if (!getTask(taskId).enabled)
				throw new Error('Task is disabled. Ask the user to enable it in Settings > Tasks first.');
			return runTaskNow(taskId);
		}
		if (!request || Object.keys(request).length === 0) throw new Error('update needs at least one field in request.');
		return updateTask(
			taskId,
			request.prompt !== undefined || request.cronExpression !== undefined
				? { ...request, enabled: false }
				: request
		);
	},
});
