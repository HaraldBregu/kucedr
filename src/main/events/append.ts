import { appendFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { WorkEvent } from '../../shared/event_types';
import { writeFileAtomic } from '../browser/write';
import { sealLine } from '../vault/seal_line';
import { eventsFile } from './file';

const MAX_BYTES = 1_000_000;
const KEPT = 2_000;

export function appendEvent(event: WorkEvent): void {
	const file = eventsFile();
	try {
		mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES)
			writeFileAtomic(file, `${readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-KEPT).join('\n')}\n`);
		// The reply of a task is left out: it does not say which chat it is from, so it would stay when that chat is deleted.
		const logged = event.type.startsWith('task.') ? { ...event, payload: { ...event.payload, report: undefined } } : event;
		appendFileSync(file, `${sealLine(JSON.stringify(logged))}\n`, { mode: 0o600 });
	} catch (error) {
		console.warn('[Events]', 'The event could not be logged.', error);
	}
}
