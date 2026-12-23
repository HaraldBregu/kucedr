import { drafts } from './all';

export function readDraft(sessionId: string, workspaceId?: string): string {
	return drafts(workspaceId)[sessionId]?.text ?? '';
}
