import { existsSync } from 'node:fs';
import path from 'node:path';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import { userDataLocation } from '../shared/user_data_location';
import { resumeVault, setVault } from './state';
import { settingsLocation } from '../shared/settings_location';

// An install with no saved choice starts with encryption on. One that already has chats is told
// once, on Home, and can turn it off there. Needs the system keystore, so it runs once the app is
// ready.
export function enableVaultOnFreshInstall(): void {
	const data = userDataLocation();
	if (existsSync(path.join(settingsLocation(), 'vault.json'))) return resumeVault();
	if (isSafeStorageAvailable()) setVault(true, existsSync(path.join(data, 'sessions')));
}
