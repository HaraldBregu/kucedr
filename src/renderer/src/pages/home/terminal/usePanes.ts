import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { scoped } from '@/spaces/scoped';
import { stored } from '../stored';
import { frames } from './frames';
import { layout, type Layout } from './layout';

const key = 'terminal-panes';

// The panes of a terminal, from saved when given. A bot's are kept for its chat, and laid out again when the chat is shown,
// without those whose sessions are gone.
export function usePanes(session: string, bot: string | undefined, saved: Layout | undefined): [Layout, Dispatch<SetStateAction<Layout>>] {
	const [kept] = useState(() => (bot ? stored<Record<string, Layout>>(key, {})[session] : undefined));
	const [panes, setPanes] = useState<Layout>(saved ?? session);
	const [ready, setReady] = useState(!kept);
	useEffect(() => {
		if (!bot || !kept) return;
		void window.bots
			.sessions(bot)
			.then((chats) => {
				const gone = frames(kept).filter(({ id }) => id !== session && !chats.some((chat) => chat.id === id));
				setPanes(gone.reduce<Layout>((current, { id }) => layout(current, id) ?? session, kept));
			})
			.catch(() => undefined)
			.finally(() => setReady(true));
	}, [bot, kept, session]);
	useEffect(() => {
		if (!bot || !ready) return;
		const { [session]: _previous, ...others } = stored<Record<string, Layout>>(key, {});
		localStorage.setItem(scoped(key), JSON.stringify(typeof panes === 'string' ? others : { ...others, [session]: panes }));
	}, [bot, ready, session, panes]);
	return [panes, setPanes];
}
