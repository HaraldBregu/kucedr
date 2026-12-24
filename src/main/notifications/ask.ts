import { setTimeout as delay } from 'node:timers/promises';
import { app, Notification } from 'electron';
import { loadTranslations } from '../i18n';
import { getLanguage, setNotificationsEnabled } from '../settings_store';

const TRIES = 60;

export async function askForNotifications(): Promise<'granted' | 'denied'> {
	setNotificationsEnabled(true);
	const body = (
		loadTranslations(getLanguage(), 'main') as unknown as { notifications: { test: string } }
	).notifications.test;
	for (let left = TRIES; left > 0; left -= 1) {
		const notification = new Notification({ title: app.name, body });
		const shown = await new Promise<boolean>((resolve) => {
			notification.once('show', () => resolve(true));
			notification.once('failed', () => resolve(false));
			notification.show();
		});
		if (shown) return 'granted';
		await delay(1_000);
	}
	return 'denied';
}
