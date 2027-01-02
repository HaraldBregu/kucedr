import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { scoped } from '@/spaces/scoped';
import { stored } from '../stored';
import { frames } from './frames';
import { layout, type Layout } from './layout';

const key = 'terminal-panes';
const has = (panes: Layout, session: string): boolean => frames(panes).some(({ id }) => id === session);

// The panes of a terminal, from saved when given, and whether they are all laid out. A bot's are kept, and laid out again when the
// chat of any of them is shown, without those whose sessions are gone.
export function usePanes(session: string, bot: string | undefined, saved: Layout | undefined): [Layout, Dispatch<SetStateAction<Layout>>, boolean] {
	const [kept] = useState(() => (bot ? stored<Layout[]>(key, []).find((panes) => has(panes, session)) : undefined));
	const [panes, setPanes] = useState<Layout>(saved ?? session);
	const [ready, setReady] = useState(!kept);
	useEffect(() => {
		if (!bot || !kept) return;
		void window.bots
			.sessions(bot)
			.then((chats) => {
				const gone = frames(kept).filter(({ id }) => id !== session && !chats.some((chat) => chat.id === id));
				setPanes(gone.reduce<Layout>((current, { id }) => layout(current, id) ?? session, kept));
				setReady(true);
			})
			.catch(() => setReady(true));
	}, [bot, kept, session]);
	useEffect(() => {
		if (!bot || !ready) return;
		const others = stored<Layout[]>(key, []).filter((other) => !frames(other).some(({ id }) => has(panes, id)));
		localStorage.setItem(scoped(key), JSON.stringify(typeof panes === 'string' ? others : [...others, panes]));
	}, [bot, ready, panes]);
	return [panes, setPanes, ready];
}
