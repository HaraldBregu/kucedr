import { mkdirSync, watch } from 'node:fs';
import path from 'node:path';
import { SESSION_INFO_FILE, SESSION_MESSAGES_FILE } from './session_types';

export function watchSessions(root: string, onChange: () => void): void {
	let timer: NodeJS.Timeout | undefined;
	mkdirSync(root, { recursive: true });
	try {
		watch(root, { recursive: true }, (_event, file) => {
			const name = file ? path.basename(file) : undefined;
			if (name && name !== SESSION_MESSAGES_FILE && name !== SESSION_INFO_FILE) return;
			clearTimeout(timer);
			timer = setTimeout(onChange, 300);
		}).on('error', () => undefined);
	} catch {
		void 0;
	}
}
