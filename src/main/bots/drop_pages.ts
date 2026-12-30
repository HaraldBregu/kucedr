import fs from 'node:fs';
import path from 'node:path';
import type { BotTrigger } from '../../shared/bot';
import { pageFile } from './page_file';

// Deletes the kept page texts of a task but for the pages these triggers still watch.
export function dropPages(folder: string, task: string, triggers: readonly BotTrigger[] = []): void {
	if (!fs.existsSync(folder)) return;
	const kept = triggers.flatMap((trigger) => (trigger.kind === 'page' ? [path.basename(pageFile(folder, task, trigger.url))] : []));
	// Saved before a task could watch several pages; the listener takes it over.
	if (kept.length) kept.push(`${task}.json`);
	for (const name of fs.readdirSync(folder))
		if ((name === `${task}.json` || name.startsWith(`${task}-`)) && !kept.includes(name)) fs.rmSync(path.join(folder, name), { force: true });
}
