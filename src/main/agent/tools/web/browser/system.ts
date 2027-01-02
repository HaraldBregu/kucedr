import { systemPreferences } from 'electron';
import type { BrowserSitePermission } from '../../../../../shared/browser';

export async function systemBlocks(kind: BrowserSitePermission): Promise<boolean> {
	if (process.platform === 'darwin') return !(await systemPreferences.askForMediaAccess(kind));
	return (
		process.platform === 'win32' &&
		['denied', 'restricted'].includes(systemPreferences.getMediaAccessStatus(kind))
	);
}
