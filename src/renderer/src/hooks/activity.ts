import { useEffect, useState } from 'react';
import type { CodingActivity } from '@shared/coding_types';

const EMPTY: CodingActivity = { sessions: [], approvals: [] };

// With a chat only its own sessions, so that the work of other chats does not render it again.
export function useActivity(chatId?: string): CodingActivity {
	const [activity, setActivity] = useState<CodingActivity>(EMPTY);
	useEffect(() => {
		const take = (next: CodingActivity): void => {
			if (chatId === undefined) return setActivity(next);
			const sessions = next.sessions.filter((session) => session.chatId === chatId);
			setActivity((current) => (sessions.length || current.sessions.length ? { ...next, sessions } : current));
		};
		const load = (): void => void window.coder.activity().then(take).catch(() => undefined);
		load();
		return window.coder.onActivityChanged(load);
	}, [chatId]);
	return activity;
}
