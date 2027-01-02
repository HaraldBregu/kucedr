import { useCallback } from 'react';
import { parsePath, useNavigate } from 'react-router-dom';
import { useChatSession } from '@/contexts/chat-session';
import { botPath, isChatPath } from './path';

// Leaves the open chat, which was deleted, archived or moved, for a bot's next one or a new one, which takes its place in the history.
export function useFreshChat(): (next?: { readonly bot: string; readonly session: string }) => void {
	const navigate = useNavigate();
	const { setSessionId } = useChatSession();
	return useCallback(
		(next) => {
			const id = next?.session ?? crypto.randomUUID();
			// The address now, not the one drawn: a chat that answers is left only once it ends, with Settings or another page open by then.
			if (!isChatPath(parsePath(window.location.hash.slice(1)).pathname ?? '')) setSessionId(id);
			else if (next) void navigate(botPath(next.bot, id), { replace: true });
			else void navigate('/home', { replace: true, state: { chat: id } });
		},
		[navigate, setSessionId]
	);
}
