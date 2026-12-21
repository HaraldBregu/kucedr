import path from 'node:path';
import fs from 'node:fs';
import { MAX_QUIET_SECONDS, MIN_QUIET_SECONDS } from './tasks_limits';
import { triggerFolder } from './tasks_trigger_folder';
import type { TaskFileTrigger } from './tasks_types';

export function normalizeTrigger(request: TaskFileTrigger, root: string): TaskFileTrigger {
	const { folder, suffix, quietSeconds } = request;
	const ending = suffix?.trim();
	if (
		typeof folder !== 'string' ||
		(suffix !== undefined &&
			(typeof suffix !== 'string' || ending!.length > 20 || /[*?[\]{}/\\]/.test(ending!))) ||
		(quietSeconds !== undefined &&
			!(
				Number.isInteger(quietSeconds) &&
				quietSeconds >= MIN_QUIET_SECONDS &&
				quietSeconds <= MAX_QUIET_SECONDS
			))
	) {
		throw new Error('The file trigger is invalid.');
	}
	return {
		folder: path.relative(fs.realpathSync(root), triggerFolder(root, folder)),
		...(ending ? { suffix: ending } : {}),
		...(quietSeconds === undefined ? {} : { quietSeconds }),
	};
}
