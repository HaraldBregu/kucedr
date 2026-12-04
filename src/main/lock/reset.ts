import type { LockState } from '../../shared/lock';
import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { verifyOwner } from './owner';
import { clearLock, getLock } from './state';

export async function resetLock(): Promise<LockState> {
	const state = getLock();
	if (!state.locked || !state.resetAvailable) return state;
	const { lock } = loadTranslations(getLanguage(), 'main') as unknown as {
		lock: { resetReason: string };
	};
	if (!(await verifyOwner(lock.resetReason))) return getLock();
	return clearLock();
}
