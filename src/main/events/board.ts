import type { BoardEntry } from '../../shared/event_types';
import { applyEvent } from './apply';
import { readEvents } from './read';

let loaded: Map<string, BoardEntry> | undefined;

export function board(): Map<string, BoardEntry> {
	if (loaded) return loaded;
	loaded = new Map();
	for (const event of readEvents()) if (event.schema === 1) applyEvent(loaded, event);
	for (const [source, entry] of loaded)
		if (entry.state === 'running') loaded.set(source, { ...entry, state: 'failed' });
	return loaded;
}
