import { randomUUID } from 'node:crypto';
import { BOT_TASK_MAX, BOT_TRIGGERS_MAX, type BotTask, type BotTaskInput } from '../../shared/bot';
import { taskTriggers } from '../../shared/triggers/list';
import { sameTrigger } from '../../shared/triggers/same';
import { withTriggers } from '../../shared/triggers/set';
import { MODEL_REASONING_EFFORTS } from '../../shared/agent_types';
import { CODING_THINKING_LEVELS } from '../../shared/coding_types';
import { codingHarnesses } from '../coding/harnesses';
import { hookOpen } from '../tasks/tasks_hook_open';
import { hookSeal } from '../tasks/tasks_hook_seal';
import { hookToken } from '../tasks/tasks_hook_token';
import { listBots } from './list';
import { checkTrigger } from './trigger';
import { phrase } from '../phrase';

// One background task as it is saved: trimmed, with an id and triggers that can be listened for. folder: the bot's own.
export function checkTask(input: BotTaskInput, folder?: string): BotTask {
	const text = typeof input?.text === 'string' ? input.text.trim() : '';
	if (!text || text.length > BOT_TASK_MAX) throw new Error(phrase('taskText'));
	const { harness, model, effort } = input;
	if (
		harness !== undefined &&
		(!codingHarnesses().some((entry) => entry.info.id === harness?.id) ||
			(harness.modelId !== undefined && typeof harness.modelId !== 'string') ||
			(harness.effort !== undefined && !CODING_THINKING_LEVELS.includes(harness.effort)) ||
			(harness.toolMode !== undefined && harness.toolMode !== 'coding' && harness.toolMode !== 'auto'))
	)
		throw new Error(phrase('taskHarness', { value: codingHarnesses().map((entry) => entry.info.id).join(', ') }));
	if ((model !== undefined && (typeof model?.providerId !== 'string' || typeof model.modelId !== 'string')) || (effort !== undefined && !MODEL_REASONING_EFFORTS.includes(effort)))
		throw new Error('Invalid background task model.');
	if (harness && model) throw new Error(phrase('taskEngine'));
	if (effort && !model) throw new Error(phrase('taskEffort'));
	const own = harness
		? { harness: { id: harness.id, ...(harness.modelId ? { modelId: harness.modelId } : {}), ...(harness.effort ? { effort: harness.effort } : {}), ...(harness.toolMode ? { toolMode: harness.toolMode } : {}) } }
		: model?.providerId && model.modelId
			? { model: { providerId: model.providerId, modelId: model.modelId }, ...(effort ? { effort } : {}) }
			: {};
	const id = typeof input.id === 'string' && input.id ? input.id : randomUUID();
	if (input.also !== undefined && !Array.isArray(input.also)) throw new Error('Invalid background task trigger.');
	const given = taskTriggers(input);
	if (given.length > BOT_TRIGGERS_MAX) throw new Error(phrase('taskTriggerLimit', { value: BOT_TRIGGERS_MAX }));
	const owner = listBots().find((bot) => bot.tasks?.some((task) => task.id === id));
	const checked = given.map((trigger) => checkTrigger(trigger, id, owner, folder));
	const triggers = checked.filter((trigger, index) => checked.findIndex((other) => sameTrigger(other, trigger)) === index);
	// The secret is the app's to set: the one the task was saved with stays while it can still be read, and one that comes in is not taken.
	const hook = owner?.tasks?.find((task) => task.id === id)?.hook;
	const task: BotTask = { id, text, ...own, ...(input.disabled === true ? { disabled: true as const } : {}) };
	return {
		...withTriggers(task, triggers),
		...(triggers.some((trigger) => trigger.kind === 'webhook') ? { hook: hook && hookOpen(hook) ? hook : hookSeal(hookToken()) } : {}),
	};
}
