import { scoped } from '@/spaces/scoped';
import { holdAttachments } from './hold';
import { DRAFT_STORAGE_KEY } from './read';
import { anonymousDrafts } from '../draft/anonymous';
import { MAX_DRAFTS } from '../draft/save';

export function saveDraftAttachments(
	sessionId: string,
	attachments: readonly { readonly path?: string; readonly file: Pick<File, 'name' | 'type'> }[],
	workspace?: string
): void {
	const entries = attachments.flatMap(({ path, file }) =>
		path ? [{ path, name: file.name, mimeType: file.type }] : []
	);
	const anonymous = anonymousDrafts.get(sessionId);
	if (anonymous) {
		anonymous.attachments = entries;
		holdAttachments();
		return;
	}
	try {
		const drafts = JSON.parse(localStorage.getItem(scoped(DRAFT_STORAGE_KEY, workspace)) ?? '{}') as Record<
			string,
			unknown
		>;
		const next = drafts && typeof drafts === 'object' && !Array.isArray(drafts) ? drafts : {};
		delete next[sessionId];
		next[sessionId] = entries;
		localStorage.setItem(
			scoped(DRAFT_STORAGE_KEY, workspace),
			JSON.stringify(
				Object.fromEntries(
					Object.entries(next)
						.filter(([, kept]) => Array.isArray(kept) && kept.length > 0)
						.slice(-MAX_DRAFTS)
				)
			)
		);
		holdAttachments();
	} catch {
		return;
	}
}
