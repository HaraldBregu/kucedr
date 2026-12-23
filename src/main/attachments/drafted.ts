import { held } from './held';

export function drafted(except?: string): string[] {
	return [held.drafts ?? {}, ...held.anonymous.values()].flatMap((drafts) =>
		Object.entries(drafts).flatMap(([sessionId, files]) => (sessionId === except ? [] : files))
	);
}
