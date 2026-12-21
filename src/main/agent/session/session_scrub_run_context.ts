import { runContextText, SECTION_BREAK } from './session_add_run_context';
import { persist } from './session_persist';
import type { SessionState } from './session_types';

const MEMORY_SECTION = '## Memory\n';
const AFTER_MEMORY = '## Background work\n';
const markers = / <!-- kucedr:(?:fact|summary|source|created|retired|reason):[^ ]* -->/g;

export function scrubRunContext(state: SessionState, stored: string): void {
	const live = new Set<string>();
	for (const line of stored.split('\n'))
		if (/^\s*[-*+]\s/.test(line) && !line.includes('<!-- kucedr:retired:'))
			live.add(line.replace(markers, '').trim());
	let changed = false;
	for (const message of state.messages) {
		if (runContextText(message) === undefined || !Array.isArray(message.content)) continue;
		for (const block of message.content) {
			if (block.runContext !== true || typeof block.text !== 'string') continue;
			let inMemory = false;
			const text = block.text
				.split(SECTION_BREAK)
				.map((section) => {
					if (section.startsWith(MEMORY_SECTION)) inMemory = true;
					else if (section.startsWith(AFTER_MEMORY)) inMemory = false;
					return inMemory
						? section
								.split('\n')
								.filter((line) => !/^\s*[-*+]\s/.test(line) || live.has(line.trim()))
								.join('\n')
						: section;
				})
				.join('\n\n');
			if (text === block.text) continue;
			block.text = text;
			changed = true;
		}
	}
	if (changed && !(state.lease && state.pendingMessages)) persist(state);
}
