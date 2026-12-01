import { powerMonitor } from 'electron';
import { lockPasswords } from './passwords';

const IDLE_SECONDS = 15 * 60;

// Saved passwords behind a primary password lock again when the computer sleeps, the screen
// locks, or no one has touched it for 15 minutes.
export function watchPasswordLock(): void {
	powerMonitor.on('lock-screen', lockPasswords);
	powerMonitor.on('suspend', lockPasswords);
	setInterval(() => {
		if (powerMonitor.getSystemIdleTime() >= IDLE_SECONDS) lockPasswords();
	}, 30_000).unref();
}
