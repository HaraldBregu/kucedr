import { app, BrowserWindow, powerMonitor } from 'electron';
import { getLock, lock } from './state';

export function watchIdle(): void {
	let left = Date.now();
	app.on('browser-window-blur', () => {
		left = Date.now();
	});
	powerMonitor.on('lock-screen', lock);
	powerMonitor.on('suspend', lock);
	setInterval(() => {
		const { idleMinutes } = getLock();
		const unused = BrowserWindow.getFocusedWindow()
			? powerMonitor.getSystemIdleTime()
			: (Date.now() - left) / 1000;
		if (idleMinutes > 0 && unused >= idleMinutes * 60) lock();
	}, 30_000);
}
