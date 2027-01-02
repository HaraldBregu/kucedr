import { APP_EVENTS } from './events';

// A web link opens in the app's browser where the window has one to show; elsewhere, and for other links such as mail,
// in the system's own.
export function openWebLink(url: string): void {
	if (/^https?:/i.test(url) && !window.dispatchEvent(new CustomEvent(APP_EVENTS.openLink, { detail: url, cancelable: true }))) return;
	void window.app.openExternalUrl(url);
}
