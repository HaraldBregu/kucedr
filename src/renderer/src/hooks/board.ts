import { useEffect, useState } from 'react';
import type { BoardEntry } from '@shared/event_types';

// open: a list that is opened loads again, since entries of deleted chats go without an event.
export function useBoard(open?: boolean): BoardEntry[] {
	const [entries, setEntries] = useState<BoardEntry[]>([]);
	useEffect(() => {
		const load = (): void => void window.events.board().then(setEntries).catch(() => undefined);
		load();
		return window.events.onChanged(load);
	}, [open]);
	return entries;
}
