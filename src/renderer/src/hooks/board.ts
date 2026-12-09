import { useEffect, useState } from 'react';
import type { BoardEntry } from '@shared/event_types';

export function useBoard(): BoardEntry[] {
	const [entries, setEntries] = useState<BoardEntry[]>([]);
	useEffect(() => {
		const load = (): void => void window.events.board().then(setEntries).catch(() => undefined);
		load();
		return window.events.onChanged(load);
	}, []);
	return entries;
}
