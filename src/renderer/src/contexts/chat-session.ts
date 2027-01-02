import { createContext, useContext } from 'react';
import { scoped } from '@/spaces/scoped';

export const DEFAULT_CHAT_SESSION_ID = 'home';

const CHAT_SESSION_STORAGE_KEY = 'chat-session-id';

export function readPersistedChatSessionId(): string {
	try {
		const stored = localStorage.getItem(scoped(CHAT_SESSION_STORAGE_KEY));
		if (stored) return stored;
	} catch {
		/* empty */
	}
	const id = crypto.randomUUID();
	persistChatSessionId(id);
	return id;
}

export function persistChatSessionId(sessionId: string): void {
	try {
		localStorage.setItem(scoped(CHAT_SESSION_STORAGE_KEY), sessionId);
	} catch {
		/* empty */
	}
}

interface ChatSessionContextValue {
	sessionId: string;
	setSessionId: (sessionId: string) => void;
	sessionTitle?: string;
	sessionTitleSessionId?: string;
	setSessionTitle?: (title: string | undefined, sessionId?: string) => void;
}

export const ChatSessionContext = createContext<ChatSessionContextValue>({
	sessionId: DEFAULT_CHAT_SESSION_ID,
	setSessionId: () => {},
	sessionTitle: undefined,
	sessionTitleSessionId: undefined,
	setSessionTitle: () => {},
});

export function useChatSession(): ChatSessionContextValue {
	return useContext(ChatSessionContext);
}
