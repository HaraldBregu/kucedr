import { parseMemories } from './parse';
import { LOGGED } from './unlogged';

const DAY = 86_400_000;
const planned = /^(?:plans?|commitments?|awaiting|pending|piani|impegni)$/i;
const remembered = /^(?:remembered|ricordat[io])$/i;
const awaiting = /\b(?:awaiting|waiting for|pending|in attesa)\b/i;

export function expiredMemories(markdown: string, now = new Date()): string[] {
	return parseMemories(markdown)
		.filter((entry) => {
			if (entry.retiredAt || entry.fact.startsWith(LOGGED) || remembered.test(entry.section ?? '')) return false;
			if (!(awaiting.test(entry.fact) || planned.test(entry.section ?? ''))) return false;
			const dates = (entry.fact.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? []).map(Date.parse);
			if (dates.length && dates.every((date) => date + DAY <= now.getTime())) return true;
			return (
				awaiting.test(entry.fact) &&
				Boolean(entry.createdAt) &&
				now.getTime() - Date.parse(entry.createdAt!) > 30 * DAY
			);
		})
		.map((entry) => entry.id);
}
