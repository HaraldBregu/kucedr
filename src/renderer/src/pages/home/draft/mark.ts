import { readDraftAttachments } from '../attachments/read';
import { saveDraftAttachments } from '../attachments/save';
import { anonymousDrafts } from './anonymous';
import { readDraft } from './read';
import { saveDraft } from './save';

export function markAnonymous(sessionId: string, anonymous: boolean): void {
	if (anonymous === anonymousDrafts.has(sessionId)) return;
	const text = readDraft(sessionId);
	const attachments = readDraftAttachments(sessionId).map(({ path, name, mimeType }) => ({
		path,
		file: { name, type: mimeType },
	}));
	saveDraft(sessionId, '');
	saveDraftAttachments(sessionId, []);
	if (anonymous) anonymousDrafts.set(sessionId, {});
	else anonymousDrafts.delete(sessionId);
	saveDraft(sessionId, text);
	saveDraftAttachments(sessionId, attachments);
}
