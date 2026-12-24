import { drafts } from './all';
import { anonymousDrafts } from './anonymous';

export function readDraft(sessionId: string, workspace?: string): string {
	const anonymous = anonymousDrafts.get(sessionId);
	return (anonymous ?? drafts(workspace)[sessionId])?.text ?? '';
}
