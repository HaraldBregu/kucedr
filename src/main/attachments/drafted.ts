import { held } from './held';

export function drafted(except?: string): string[] {
	return Object.entries(held.drafts ?? {}).flatMap(([sessionId, files]) => (sessionId === except ? [] : files));
}
