import { openChat } from '@/chat/open';
import { APP_EVENTS } from '@/lib/events';
import { openDraft } from '../hooks/useHomeAgent';
import { draftSpaces } from './gone';
import { revise } from './revise';
import { saveDraft } from './save';

// Gives a dictated text that comes after its chat was left to that chat, in the place of what was already written of it: in the
// prompt on show when the chat is open again, else in its draft.
export function giveDraft(sessionId: string, text: string, workspace: string, written: string): void {
	const detail = { text, written };
	if (openChat.id === sessionId && !window.dispatchEvent(new CustomEvent(APP_EVENTS.giveText, { detail, cancelable: true }))) return;
	const moved = draftSpaces.get(sessionId);
	const space = moved === undefined ? workspace : moved;
	if (space === null || draftSpaces.get(space) === null) return;
	saveDraft(sessionId, revise(openDraft(sessionId, space), text, written), space);
}
