import { drafts } from './all';

export function readDraft(sessionId: string): string {
	return drafts()[sessionId]?.text ?? '';
}
