import { setTimeout as sleep } from 'node:timers/promises';
import { openAppWindows } from './app_render';

/** Closes every app window on quit. As when its window is closed, a page may save in `beforeunload`; one that does not end within a second is ended. */
export async function destroyAllApps(): Promise<void> {
	await Promise.all(
		[...openAppWindows.values()].map(async ({ window, contents }) => {
			if (window.isDestroyed()) return;
			if (contents && !contents.isDestroyed()) {
				const ended = new Promise<void>((resolve) => contents.once('destroyed', () => resolve()));
				contents.close({ waitForBeforeUnload: true });
				await Promise.race([ended, sleep(1000)]);
				// Nobody can tell when the file the page saved last is written.
				await sleep(200);
			}
			if (!window.isDestroyed()) window.destroy();
		})
	);
}
