import { vaultKey } from './key';
import { isVaultEnabled } from './state';

// Whether nothing saved encrypted can be read now, since the system does not hand out the key.
export function isVaultLocked(): boolean {
	if (!isVaultEnabled()) return false;
	try {
		vaultKey();
		return false;
	} catch {
		return true;
	}
}
