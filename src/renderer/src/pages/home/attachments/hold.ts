import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { anonymousDrafts } from '../draft/anonymous';
import { stored } from '../stored';
import { DRAFT_STORAGE_KEY } from './read';

export function holdAttachments(): void {
	const drafts: Record<string, string[]> = {};
	const anonymous: Record<string, string[]> = {};
	const hold = (held: Record<string, string[]>, id: string, entries: unknown): void => {
		if (Array.isArray(entries))
			(held[id] ??= []).push(...entries.map((entry) => entry?.path).filter((path) => typeof path === 'string'));
	};
	for (const key of Object.keys(localStorage)) {
		const [name, workspace = DEFAULT_WORKSPACE] = key.split('@');
		if (name !== DRAFT_STORAGE_KEY) continue;
		for (const [id, entries] of Object.entries(stored<Record<string, unknown>>(name, {}, workspace))) hold(drafts, id, entries);
	}
	for (const [id, { attachments }] of anonymousDrafts) hold(anonymous, id, attachments);
	window.agent.holdPromptFiles(drafts, anonymous);
}
