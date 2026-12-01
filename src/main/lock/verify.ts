import { systemPreferences } from 'electron';
import type { UserCheck } from '../../shared/lock';
import { primaryState, unlockPrimary, unlockWithTouch } from '../browser/passwords';
import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { helloAvailable, verifiedNow } from './hello';
import { checkPassphrase, getLock } from './state';

// One check covers what the user does in the next minute, as other password managers do.
const GRACE_MS = 60_000;
let verifiedUntil = 0;

// True for a minute after a successful check, unless the saved passwords locked since.
export const userVerified = (): boolean => Date.now() < verifiedUntil && !primaryState().locked;

const touchIdReady = (): boolean => process.platform === 'darwin' && systemPreferences.canPromptTouchID();

// With a primary password set it is the check, or Touch ID when the user allowed that for it.
export function userCheck(): UserCheck {
	const primary = primaryState();
	if (primary.set) return primary.touch && touchIdReady() ? 'touchId' : 'primary';
	if (touchIdReady()) return 'touchId';
	if (process.platform === 'win32' && helloAvailable()) return 'hello';
	return getLock().enabled ? 'passphrase' : 'none';
}

// Asks the person at the computer to prove it is them before a saved password is shown, copied
// or exported: the primary password, Touch ID, Windows Hello, or else the app lock's passphrase.
// With a primary password, passing the check also opens the saved passwords.
export async function verifyUser(passphrase?: string): Promise<void> {
	if (userVerified()) return;
	const check = userCheck();
	if (check === 'none')
		throw new Error('Turn on the app lock in Settings → Privacy to show, copy or export saved passwords.');
	const { lock } = loadTranslations(getLanguage(), 'main') as unknown as { lock: { passwordsReason: string } };
	if (check === 'primary') unlockPrimary(passphrase ?? '');
	else if (check === 'passphrase') checkPassphrase(passphrase ?? '');
	else if (check === 'hello' && !(await verifiedNow(lock.passwordsReason)))
		throw new Error('Windows Hello did not confirm it is you.');
	else if (check === 'touchId') {
		await systemPreferences.promptTouchID(lock.passwordsReason).catch(() => {
			throw new Error('Touch ID did not confirm it is you.');
		});
		if (primaryState().set) unlockWithTouch();
	}
	verifiedUntil = Date.now() + GRACE_MS;
}
