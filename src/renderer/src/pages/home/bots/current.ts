import { useEffect, useState } from 'react';
import type { Bot } from '@shared/bot';
import { APP_EVENTS } from '@/lib/events';

// The bot a chat that has just started belongs to; only such chats are still empty.
export function useStartedBot(sessionId: string): Bot | undefined {
	const [started, setStarted] = useState<{ botId: string; sessionId: string }>();
	const [bot, setBot] = useState<Bot>();

	useEffect(() => {
		const start = (event: Event): void => setStarted((event as CustomEvent<{ botId: string; sessionId: string }>).detail);
		window.addEventListener(APP_EVENTS.botChat, start);
		return () => window.removeEventListener(APP_EVENTS.botChat, start);
	}, []);

	useEffect(() => {
		let active = true;
		setBot(undefined);
		if (started?.sessionId !== sessionId) return;
		const load = (): void =>
			void window.bots
				.list()
				.then((list) => {
					if (active) setBot(list.find((item) => item.id === started.botId));
				})
				.catch(() => undefined);
		load();
		const off = window.agent.onSessionsChanged(load);
		return () => {
			active = false;
			off();
		};
	}, [started, sessionId]);

	return started?.sessionId === sessionId ? bot : undefined;
}
