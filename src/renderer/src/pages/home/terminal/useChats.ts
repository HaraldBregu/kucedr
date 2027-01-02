import { useEffect, useState } from 'react';
import type { AgentSessionSummary } from '@shared/agent_types';

// The chats of the bot whose terminal is shown, and again whenever one of them changes.
export function useChats(bot: string | undefined): readonly AgentSessionSummary[] {
	const [chats, setChats] = useState<readonly AgentSessionSummary[]>([]);
	useEffect(() => {
		if (!bot) return;
		let active = true;
		const load = (): void =>
			void window.bots
				.sessions(bot)
				.then((list) => {
					if (active) setChats(list);
				})
				.catch(() => undefined);
		load();
		const off = window.agent.onSessionsChanged(load);
		return () => {
			active = false;
			off();
		};
	}, [bot]);
	return chats;
}
