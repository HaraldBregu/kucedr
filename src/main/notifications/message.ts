import { app, Notification } from 'electron';
import { loadTranslations } from '../i18n';
import { getLanguage, getNotificationsEnabled } from '../settings_store';

// A notice for a task another user's bot handed to one of the user's bots.
export function notifyMessage(key: 'task' | 'asking', values: Record<string, string>): void {
	if (!getNotificationsEnabled() || !Notification.isSupported()) return;
	const lines = (loadTranslations(getLanguage(), 'main') as unknown as { notifications: { message: Record<string, string> } })
		.notifications.message;
	new Notification({
		title: app.name,
		body: lines[key].replace(/\{\{(\w+)\}\}/g, (_match, name: string) => values[name] ?? ''),
	}).show();
}
