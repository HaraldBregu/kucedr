import { openChat } from '@/chat/open';
import { APP_EVENTS } from '@/lib/events';
import { escapeMarkdown } from '@/lib/escape';
import { readDraft } from './read';
import { saveDraft } from './save';

// Adds a text that comes after its chat was left to that chat's prompt: the one on show when the chat is open again, else its draft.
export function giveDraft(sessionId: string, text: string, workspace: string): void {
	const detail = escapeMarkdown(text);
	if (openChat.id === sessionId && !window.dispatchEvent(new CustomEvent(APP_EVENTS.giveText, { detail, cancelable: true }))) return;
	saveDraft(sessionId, [readDraft(sessionId, workspace), detail].filter(Boolean).join('\n\n'), workspace);
}
