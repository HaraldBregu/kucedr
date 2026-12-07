import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { authLinks } from './cloud/links';

// A debugging port would let any local process drive the app and open its keychain secrets.
if (
	app.isPackaged &&
	(app.commandLine.hasSwitch('remote-debugging-port') || app.commandLine.hasSwitch('remote-debugging-pipe'))
) {
	app.exit(1);
}

if (process.defaultApp && process.argv[1]) {
	app.setAsDefaultProtocolClient('kucedr', process.execPath, [path.resolve(process.argv[1])]);
} else {
	app.setAsDefaultProtocolClient('kucedr');
}

authLinks.pushArguments(process.argv);
app.on('open-url', (event, url) => {
	event.preventDefault();
	authLinks.push(url);
});

if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.on('second-instance', (_event, commandLine) => {
		if (authLinks.pushArguments(commandLine)) return;
		const existingWindow = BrowserWindow.getAllWindows().find((win) => !win.isDestroyed());
		if (!existingWindow) return;
		if (existingWindow.isMinimized()) existingWindow.restore();
		if (!existingWindow.isVisible()) existingWindow.show();
		existingWindow.focus();
	});

	void import('./runtime');
}
