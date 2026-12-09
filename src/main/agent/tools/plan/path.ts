import { planSlug } from './slug';

export function planPath(goal: string, now: Date = new Date()): string {
	const date = [
		now.getFullYear(),
		String(now.getMonth() + 1).padStart(2, '0'),
		String(now.getDate()).padStart(2, '0'),
	].join('-');
	return `plans/${date}-${planSlug(goal)}.md`;
}
