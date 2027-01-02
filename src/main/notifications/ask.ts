import { app, Notification } from 'electron';
import { loadTranslations } from '../i18n';
import { getLanguage, setNotificationsEnabled } from '../settings_store';

export function askForNotifications(): 'unknown' {
	setNotificationsEnabled(true);
	const body = (
		loadTranslations(getLanguage(), 'main') as unknown as { notifications: { test: string } }
	).notifications.test;
	new Notification({ title: app.name, body }).show();
	return 'unknown';
}
