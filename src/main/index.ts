import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import { APP_SCHEME } from '../shared/schemes';
import { authLinks, creditLinks } from './cloud/links';
import { mainWindows } from './mains';
import { pluginLinks } from './plugins/plugins_link';
import { recoverRestoredCode } from './backup/recover';
import { recoverPluginInstalls } from './plugins/plugins_recover';
import { setStartupProxy } from './privacy/launch';
import { setupVpn } from './vpn/setup';
import { getPrivacyRoute, isPrivacyEnabled } from './privacy/state';
import { restrictUserData } from './shared/restrict_user_data';
import { phrase } from './phrase';

// A debugging port would let any local process drive the app and open its keychain secrets.
if (
	app.isPackaged &&
	process.env.KUCEDR_NETWORK_CHECK !== '1' &&
	(app.commandLine.hasSwitch('remote-debugging-port') || app.commandLine.hasSwitch('remote-debugging-pipe'))
) {
	app.exit(1);
}

if (process.defaultApp && !app.commandLine.hasSwitch('user-data-dir'))
	app.setPath('userData', `${app.getPath('userData')}_debug`);
restrictUserData();
setStartupProxy();
app.commandLine.appendSwitch('disable-blink-features', 'WebBluetooth,Serial');
setupVpn(app.isPackaged);
app.userAgentFallback = app.userAgentFallback
	.split(' ')
	.filter((part) => !/^electron\//i.test(part) && !part.startsWith(`${app.getName()}/`))
	.join(' ')
	.replace(/Chrome\/(\d+)[\d.]*/, 'Chrome/$1.0.0.0');
app.on('session-created', (created) => created.setSpellCheckerLanguages([]));

if (process.defaultApp && process.argv[1]) {
	app.setAsDefaultProtocolClient(APP_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
} else {
	app.setAsDefaultProtocolClient(APP_SCHEME);
}

app.on('select-client-certificate', (event, _contents, _url, _list, callback) => {
	event.preventDefault();
	callback();
});

const links = [authLinks, pluginLinks, creditLinks];
links.some((broker) => broker.pushArguments(process.argv));
app.on('open-url', (event, url) => {
	event.preventDefault();
	links.some((broker) => broker.push(url));
});

if (process.platform === 'win32' && app.isPackaged) app.setAppUserModelId('com.kucedr.kucedr');

if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	if (process.defaultApp) app.on('will-quit', () => app.removeAsDefaultProtocolClient(APP_SCHEME));
	app.on('second-instance', (_event, commandLine) => {
		if (links.some((broker) => broker.pushArguments(commandLine))) return;
		const existingWindow = BrowserWindow.getAllWindows().find((win) => !win.isDestroyed() && mainWindows.has(win));
		if (!existingWindow) return;
		if (existingWindow.isMinimized()) existingWindow.restore();
		if (!existingWindow.isVisible()) existingWindow.show();
		existingWindow.focus();
	});

	void (async () => {
		if (isPrivacyEnabled()) {
			const { installPrivacyTransport } = await import('./privacy/transport');
			installPrivacyTransport(getPrivacyRoute());
		}
		recoverRestoredCode();
		recoverPluginInstalls();
		await import('./runtime');
	})().catch((error: unknown) => {
		dialog.showErrorBox(phrase('notStarted'), error instanceof Error ? error.message : String(error));
		app.exit(1);
	});
}
