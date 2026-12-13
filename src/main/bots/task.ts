import { randomUUID } from 'node:crypto';
import type { BotTask, BotTaskInput } from '../../shared/bot';
import { normalizeCron } from '../tasks/tasks_normalize_cron';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { currentWorkspace } from '../workspaces/current';

// One background task as it is saved: trimmed, with an id and a trigger that can be listened for.
export function checkTask(input: BotTaskInput): BotTask {
	const text = typeof input?.text === 'string' ? input.text.trim() : '';
	if (!text || text.length > 4000) throw new Error('A background task needs a description of at most 4,000 characters.');
	const { trigger } = input;
	const id = typeof input.id === 'string' && input.id ? input.id : randomUUID();
	if (trigger === undefined) return { id, text };
	if (trigger.kind === 'start') return { id, text, trigger: { kind: 'start' } };
	if (trigger.kind === 'schedule') {
		const cron = typeof trigger.cron === 'string' ? normalizeCron(trigger.cron) : '';
		if (!cron) throw new Error('A scheduled background task needs a cron expression.');
		return { id, text, trigger: { kind: 'schedule', cron } };
	}
	if (trigger.kind !== 'files' || typeof trigger.folder !== 'string' || trigger.folder.length > 500)
		throw new Error('Invalid background task trigger.');
	try {
		triggerFolder(currentWorkspace().files, trigger.folder);
	} catch (error) {
		throw new Error(error instanceof Error && !('code' in error) ? error.message : 'The trigger folder was not found in the workspace files.', { cause: error });
	}
	return { id, text, trigger: { kind: 'files', folder: trigger.folder.trim() } };
}
