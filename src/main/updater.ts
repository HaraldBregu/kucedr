import electronUpdater from 'electron-updater';
import type { EventBus } from './event_bus';
import type { LoggerService } from './shared';
import { AppChannels } from '../shared/ipc_channels_definitions';
import { getUpdateChannel } from './settings_store';
import { getPrivacyRoute, isPrivacyEnabled } from './privacy/state';

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

export const { autoUpdater } = electronUpdater;

export let availableUpdateVersion: string | null = null;

export function startUpdater(eventBus: EventBus, logger: LoggerService): void {
	autoUpdater.autoDownload = false;
	// electron-updater sends a random install ID on every check; the same value for everyone removes it.
	autoUpdater.requestHeaders = { 'x-user-staging-id': '00000000-0000-0000-0000-000000000000' };
	const route = getPrivacyRoute();
	const routed = isPrivacyEnabled()
		? route
			? autoUpdater.netSession.setProxy({ mode: 'fixed_servers', proxyRules: route })
			: null
		: Promise.resolve();
	autoUpdater.on('update-available', (info) => {
		availableUpdateVersion = info.version;
		eventBus.broadcast(AppChannels.updateAvailable, info.version);
	});
	const check = (): void => {
		const channel = getUpdateChannel();
		if (channel === 'off' || !routed) return;
		autoUpdater.allowPrerelease = channel === 'beta';
		void routed
			.then(() => autoUpdater.checkForUpdates())
			.catch((error) => logger.warn('Updater', 'Update check failed', error));
	};
	eventBus.on('updates:changed', () => {
		availableUpdateVersion = null;
		eventBus.broadcast(AppChannels.updateAvailable, null);
		check();
	});
	let timer: ReturnType<typeof setInterval> | undefined;
	eventBus.on('main:opened', () => {
		if (timer) return;
		check();
		timer = setInterval(check, CHECK_INTERVAL_MS);
	});
}
