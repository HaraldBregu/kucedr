import { scoped } from '@/spaces/scoped';

export const DRAFTS_STORAGE_KEY = 'kucedr-prompt-drafts';

export function drafts(workspaceId?: string): Record<string, { text: string; at: number }> {
	try {
		const stored = JSON.parse(localStorage.getItem(scoped(DRAFTS_STORAGE_KEY, workspaceId)) ?? '{}') as Record<
			string,
			{ text?: unknown; at?: unknown } | null
		> | null;
		if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
		return Object.fromEntries(
			Object.entries(stored).filter(
				(entry): entry is [string, { text: string; at: number }] =>
					typeof entry[1]?.text === 'string' && typeof entry[1].at === 'number'
			)
		);
	} catch {
		return {};
	}
}
