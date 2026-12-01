import { systemPreferences } from 'electron';
import type { UserCheck } from '../../shared/lock';
import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { helloAvailable, verifiedNow } from './hello';
import { checkPassphrase, getLock } from './state';

// One check covers what the user does in the next minute, as other password managers do.
const GRACE_MS = 60_000;
let verifiedUntil = 0;

// True for a minute after a successful check.
export const userVerified = (): boolean => Date.now() < verifiedUntil;

export function userCheck(): UserCheck {
	if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) return 'touchId';
	if (process.platform === 'win32' && helloAvailable()) return 'hello';
	return getLock().enabled ? 'passphrase' : 'none';
}

// Asks the person at the computer to prove it is them before a saved password is shown, copied
// or exported: Touch ID, Windows Hello, or else the app lock's passphrase.
export async function verifyUser(passphrase?: string): Promise<void> {
	if (Date.now() < verifiedUntil) return;
	const check = userCheck();
	if (check === 'none')
		throw new Error('Turn on the app lock in Settings → Privacy to show, copy or export saved passwords.');
	const { lock } = loadTranslations(getLanguage(), 'main') as unknown as { lock: { passwordsReason: string } };
	if (check === 'passphrase') checkPassphrase(passphrase ?? '');
	else if (check === 'hello' && !(await verifiedNow(lock.passwordsReason)))
		throw new Error('Windows Hello did not confirm it is you.');
	else if (check === 'touchId') {
		await systemPreferences.promptTouchID(lock.passwordsReason).catch(() => {
			throw new Error('Touch ID did not confirm it is you.');
		});
	}
	verifiedUntil = Date.now() + GRACE_MS;
}
