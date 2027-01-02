import { paneEvents, type BrowserTab } from './pane';

export function answerLogin(tab: BrowserTab, credentials: { username: string; password: string } | null): void {
	const { login } = tab;
	if (!login) return;
	tab.login = undefined;
	if (credentials) login.answer(credentials.username, credentials.password);
	else login.answer();
	paneEvents.emit('change');
}
