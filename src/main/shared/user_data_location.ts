import path from 'node:path';
import os from 'node:os';

// KUCEDR_E2E_DATA_ROOT moves the data folder for tests and for the release network check
// (scripts/network.mjs), which runs the packaged app, so release builds honour it too.
export function userDataLocation(): string {
	const testLocation = process.env.KUCEDR_E2E_DATA_ROOT?.trim();
	if (testLocation) return path.resolve(testLocation);
	return path.join(os.homedir(), process.defaultApp ? '.kucedr_debug' : '.kucedr');
}
