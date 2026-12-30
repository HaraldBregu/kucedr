import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useChatSession } from '@/contexts/chat-session';
import { isChatPath } from './path';

// Leaves the open chat, which was deleted, archived or moved, for a new one that takes its place in the history.
export function useFreshChat(): () => void {
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { setSessionId } = useChatSession();
	return useCallback(() => {
		const id = crypto.randomUUID();
		if (isChatPath(pathname)) void navigate('/home', { replace: true, state: { chat: id } });
		else setSessionId(id);
	}, [navigate, pathname, setSessionId]);
}
