import { z } from 'zod';
import { MODEL_REASONING_EFFORTS } from '../../../../shared/agent_types';
import { BOT_FOLDER_MAX, BOT_TRIGGERS_MAX } from '../../../../shared/bot';
import { triggerSchema } from '../../../tasks/tasks_trigger_schema';
import { createTask, deleteTask, getTask, listTasks, runTaskNow, updateTask } from '../../../tasks';
import { taskStorePath } from '../../../tasks/tasks_store';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';
import { light } from './light';

const [schedule, , appStart, , page, event, , device] = triggerSchema.options;

const startSchema = z.discriminatedUnion('kind', [
	schedule,
	appStart,
	page,
	event,
	device,
	z.strictObject({ kind: z.literal('files'), folder: z.string().max(BOT_FOLDER_MAX).describe("A folder in the one the task works in (its folder, else the workspace files), relative to it, empty for all of it; the task starts when a file in it changes.") }),
	z
		.strictObject({ kind: z.literal('webhook') })
		.describe("The task starts when a request reaches the app's address on this computer, and gets the request's body as untrusted data. The user copies the ready command from the task's page; you cannot read the address or its secret."),
	z
		.strictObject({
			kind: z.literal('task'),
			task: z.string().min(1).max(100).describe('The id of another background task from action list, or of a bot\'s background task.'),
			on: z.enum(['start', 'end']).describe('start: each time a run of that task begins; end: each time one finishes or fails.'),
		})
		.describe('The task starts each time that other task begins a run or ends one, and at an end gets its last reply. A task is never started by a run it led to itself.'),
]);

const requestSchema = z.object({
	name: z.string().trim().min(1).optional().describe('Short human-readable task name. Required to create.'),
	description: z.string().optional().describe('What the task is for.'),
	prompt: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe('Complete instruction the background agent should execute, written in full because nobody is there to explain it. Required to create.'),
	start: z
		.union([startSchema, z.array(startSchema).max(BOT_TRIGGERS_MAX)])
		.nullable()
		.optional()
		.describe('What starts the task by itself: one trigger, or a list when any one of several starts it, such as a time and a file change. It replaces everything that started the task before. In a listed task they are cronExpression, fileTrigger, webhook, trigger and also. Left out on create, or null, it runs only when the user or you start it.'),
	model: z
		.strictObject({ providerId: z.string().min(1), modelId: z.string().min(1) })
		.nullable()
		.optional()
		.describe('The model the task runs on; left out on create, or null, the task model in Settings. Set it only when the user names a model.'),
	effort: z.enum(MODEL_REASONING_EFFORTS).nullable().optional().describe("With model: how hard it thinks; left out or null, the model's own."),
	toolsAllow: z
		.array(z.string())
		.optional()
		.describe('The built-in tools the task may use, by name; none when left out on create. It cannot ask for approval while it runs, so tools set to Ask or Deny in Settings stay off.'),
	skills: z.array(z.string()).optional().describe('The skills the task may load, by name as skill action list gives them; none when left out on create.'),
	mcp: z
		.array(z.string())
		.optional()
		.describe('The MCP tools the task may use, each as mcp__<server id>__<tool name>, the id the tool has in your own tool list; none when left out on create.'),
	folder: z
		.string()
		.nullable()
		.optional()
		.describe('Absolute path of an existing folder the task works in, in place of the workspace files; null for the workspace files again.'),
	ceilings: z
		.strictObject({
			runTokens: z.number().int().positive().optional().describe('A run stops before a model call that could pass this number of tokens.'),
			monthUsd: z.number().positive().optional().describe('When the cost of the month reaches this amount in US dollars, the task waits for the next month.'),
		})
		.optional()
		.describe('Spending limits, both replaced at once: one left out has no limit.'),
	catchUp: z.boolean().optional().describe('With a time start: run once when the app starts if a run was missed while it was closed.'),
	disabled: z
		.boolean()
		.optional()
		.describe('true switches the task off: it starts neither by itself nor by hand, and a run at work stops; false switches it on again. Only when the user asks.'),
	propose: z
		.boolean()
		.optional()
		.describe('Run on a copy of the files and let the user accept or discard the changes, instead of changing them directly.'),
});

export const taskTool = tool({
	id: 'task',
	category: 'task',
	name: 'Task',
	description:
		'Manage persisted background tasks of this workspace that run by themselves or on demand. action list returns every task with its id and settings: call it first whenever a task is named but its id is not already known in the conversation. action create saves a new task from request (name and prompt required, every other field optional) when the user asks to create, schedule, automate or regularly repeat work. A task you create waits for the user\'s approval, given in the task\'s page under Background tasks after seeing its settings, and does not run before. action update changes task taskId with only the request fields the user asked to change; changing its prompt, start, toolsAllow, skills, mcp, folder, model, ceilings or propose makes it wait for the user\'s approval again. action delete permanently removes task taskId, only on an explicit deletion request. action run starts one immediate run of task taskId without changing it; a task waiting for approval cannot be run. A task marked disabled is switched off: it does not start by itself and cannot be run until update with disabled false switches it on, which you do only when the user asks. Never use workspace files, profiles, skills, integrations or subagents as substitutes for task management.',
	inputSchema: z.object({
		action: z.enum(['list', 'create', 'update', 'delete', 'run']),
		taskId: z
			.string()
			.min(1)
			.optional()
			.describe('Exact task id from a create or list result. Required for update, delete and run.'),
		request: requestSchema
			.optional()
			.describe('The task fields: what the task needs to create, only the changed ones to update.'),
	}),
	access: ({ action }) => (action === 'list' ? {} : { write: [taskStorePath], managed: true }),
	execute: ({ action, taskId, request }) => {
		const scope = executionScope.getStore();
		if (scope?.profile === 'tasks' && action !== 'list')
			throw new Error('A scheduled task can only list tasks.');
		if (action === 'list') return listTasks().map(light);
		const { start, ceilings, ...fields } = request ?? {};
		const settings = {
			...fields,
			...(start === undefined ? {} : { trigger: start }),
			...(ceilings
				? {
						ceilings: {
							...(ceilings.runTokens === undefined ? {} : { runTokens: ceilings.runTokens }),
							...(ceilings.monthUsd === undefined ? {} : { monthMicros: Math.round(ceilings.monthUsd * 1e6) }),
						},
					}
				: {}),
		};
		if (action === 'create') {
			if (!request?.name || !request.prompt) throw new Error('create needs request.name and request.prompt.');
			const { model, effort, folder, disabled, ...rest } = settings;
			return createTask({
				...rest,
				name: request.name,
				prompt: request.prompt,
				toolsAllow: request.toolsAllow ?? [],
				skills: request.skills ?? [],
				...(model ? { model, ...(effort ? { effort } : {}) } : {}),
				...(folder ? { folder } : {}),
				...(disabled ? { disabled: true as const } : {}),
				pending: true,
				...(scope?.source === 'interactive' ? { originChatId: scope.sessionId } : {}),
			});
		}
		if (!taskId) throw new Error(`${action} needs taskId; use action list to find it.`);
		if (action === 'delete') return void deleteTask(taskId);
		if (action === 'run') {
			const task = getTask(taskId);
			if (task.pending)
				throw new Error('Task waits for the user\'s approval. Ask the user to approve it in its page under Background tasks first.');
			if (task.disabled) throw new Error('Task is switched off. It runs again once switched on with update and disabled false, only when the user asks.');
			return runTaskNow(taskId);
		}
		if (!request || Object.keys(request).length === 0) throw new Error('update needs at least one field in request.');
		const powers = ['prompt', 'start', 'toolsAllow', 'skills', 'mcp', 'folder', 'model', 'ceilings', 'propose'] as const;
		return light(updateTask(taskId, powers.some((key) => request[key] !== undefined) ? { ...settings, pending: true } : settings));
	},
});
