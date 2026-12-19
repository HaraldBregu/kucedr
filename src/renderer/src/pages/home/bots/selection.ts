import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { AgentSessionSummary } from '@shared/agent_types';

// ⌘/Ctrl-click and Shift-click selection of a bot's chats, as in the main sidebar; Backspace or Delete hands the selection, or the focused chat, to remove.
export function useChatSelection(chats: readonly AgentSessionSummary[], current: string | undefined) {
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [anchor, setAnchor] = useState<string>();
	const clear = (): void => {
		setSelected(new Set());
		setAnchor(undefined);
	};
	const targets = (chat: AgentSessionSummary): AgentSessionSummary[] =>
		selected.has(chat.id) && selected.size > 1 ? chats.filter((item) => selected.has(item.id)) : [chat];
	return {
		selected,
		clear,
		targets,
		all: (): void => setSelected(new Set(chats.map((chat) => chat.id))),
		// True when the click only changed the selection, so the chat is not opened.
		click: (event: MouseEvent, chat: AgentSessionSummary): boolean => {
			if (event.metaKey || event.ctrlKey) {
				const next = new Set(selected.size || !current ? selected : [current]);
				if (!next.delete(chat.id)) next.add(chat.id);
				setSelected(next);
				setAnchor(chat.id);
				return true;
			}
			if (event.shiftKey) {
				const index = chats.findIndex((item) => item.id === chat.id);
				const from = chats.findIndex((item) => item.id === (anchor ?? current));
				setSelected(new Set(chats.slice(Math.min(from < 0 ? index : from, index), Math.max(from, index) + 1).map((item) => item.id)));
				return true;
			}
			clear();
			return false;
		},
		keyDown: (event: KeyboardEvent, chat: AgentSessionSummary, remove: (targets: AgentSessionSummary[]) => void): void => {
			if (event.key === 'Escape') clear();
			if (event.key !== 'Delete' && event.key !== 'Backspace') return;
			event.preventDefault();
			remove(targets(chat));
		},
	};
}
