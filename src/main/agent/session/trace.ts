import { appendFileSync, statSync, utimesSync } from 'node:fs';
import { sealLine } from '../../vault/seal_line';
import { sessionPath } from './session_session_path';
import { stringifyRunEntry } from './session_stringify_run_entry';
import { SESSION_RUN_FILE } from './session_types';

export function traceCall(root: string, sessionId: string, entry: unknown): void {
	try {
		const line = stringifyRunEntry(entry);
		if (!line) return;
		const file = sessionPath(root, sessionId, SESSION_RUN_FILE);
		const { atime, mtime } = statSync(file);
		appendFileSync(file, `${sealLine(line)}\n`, 'utf8');
		utimesSync(file, atime, mtime);
	} catch {
		return;
	}
}
