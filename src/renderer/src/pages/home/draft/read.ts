import { drafts } from './all';
import { anonymousDrafts } from './anonymous';

export function readDraft(sessionId: string): string {
	const anonymous = anonymousDrafts.get(sessionId);
	return (anonymous ?? drafts()[sessionId])?.text ?? '';
}
