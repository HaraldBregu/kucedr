import { readFileSync } from 'node:fs';
import type { WorkEvent } from '../../shared/event_types';
import { unsealLine } from '../vault/unseal_line';
import { eventsFile } from './file';

export function readEvents(): WorkEvent[] {
	let content: string;
	try {
		content = readFileSync(eventsFile(), 'utf8');
	} catch {
		return [];
	}
	return content
		.split('\n')
		.filter(Boolean)
		.flatMap((line) => {
			try {
				return [JSON.parse(unsealLine(line)) as WorkEvent];
			} catch {
				return [];
			}
		});
}
