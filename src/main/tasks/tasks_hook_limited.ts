import { HOOK_PER_MINUTE } from './tasks_limits';
import { hits } from './tasks_hook_state';

export function hookLimited(id: string, now: number): boolean {
	const recent = (hits.get(id) ?? []).filter((at) => now - at < 60_000);
	if (recent.length >= HOOK_PER_MINUTE) {
		hits.set(id, recent);
		return true;
	}
	hits.set(id, [...recent, now]);
	return false;
}
