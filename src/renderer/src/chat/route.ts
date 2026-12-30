import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigate, type Location } from 'react-router-dom';
import { active } from '@/spaces/active';
import { botPathSession, isChatPath } from './path';

// The chat each entry of the window's history showed, and its workspace. It outlives the page, which a workspace switch mounts again.
const shown = new Map<string, { readonly workspace: string; readonly session: string }>();

// Opens the chat an entry of the history stands for when it is entered, so that back and forward go from chat to chat.
// An entry that names none, such as a plain /home, keeps the open chat and stands for it from then on.
export function useChatRoute({ key, pathname, state }: Location, session: string, open: (session: string) => void): void {
	const navigate = useNavigate();
	const [entered, setEntered] = useState<string>();
	const chat = isChatPath(pathname);
	const before = shown.get(key);
	const foreign = before !== undefined && before.workspace !== active.id;
	if (chat && entered !== key) {
		setEntered(key);
		const named = foreign ? undefined : (botPathSession(pathname) ?? before?.session ?? (state as { chat?: string } | null)?.chat);
		if (named && named !== session) open(named);
	}
	const enter = useEffectEvent((): void => {
		// Another workspace's bot chat cannot be shown in this one.
		if (foreign && botPathSession(pathname)) void navigate('/home', { replace: true });
		else shown.set(key, { workspace: active.id, session });
	});
	useEffect(() => {
		if (chat) enter();
	}, [chat, key]);
}
