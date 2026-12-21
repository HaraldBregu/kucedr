import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { WorkEvent } from '../../shared/event_types';
import { sealLine } from '../vault/seal_line';
import { eventsFile } from './file';

const MAX_BYTES = 1_000_000;
const KEPT = 2_000;

export function appendEvent(event: WorkEvent): void {
	const file = eventsFile();
	try {
		mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES)
			writeFileSync(
				file,
				`${readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-KEPT).join('\n')}\n`,
				{ mode: 0o600 }
			);
		appendFileSync(file, `${sealLine(JSON.stringify(event))}\n`, { mode: 0o600 });
	} catch (error) {
		console.warn('[Events]', 'The event could not be logged.', error);
	}
}
