import { createHash } from 'node:crypto';
import path from 'node:path';

// Where the last text of a watched page is kept: a file per address, as a task can watch several.
export function pageFile(folder: string, task: string, url: string): string {
	return path.join(folder, `${task}-${createHash('sha256').update(url).digest('hex').slice(0, 16)}.json`);
}
