import { paneEvents, type BrowserTab, type FrameWorld } from '../agent/tools/web/browser/pane';
import { drop } from '../agent/tools/web/browser/capture';
import { evaluate } from '../agent/tools/web/browser/frames';
import { origin } from '../agent/tools/web/browser/origin';
import { words } from '../agent/tools/web/browser/words';
import { canFill, markUsed, secretFor } from './passwords';
import { still } from './still';

// Tags the password field and the username field before it, so each can be focused by
// marker without a selector ever carrying the value. The form is the one holding the field the
// user is in, so a sign-up form elsewhere on the page is left alone; with no field focused it is
// the first sign-in form. A sign-in split over two pages has only one of the two fields.
const LOCATE = `(() => {
	for (const el of document.querySelectorAll('[data-agent-fill]')) el.removeAttribute('data-agent-fill');
	const visible = (el) => {
		const rect = el.getBoundingClientRect();
		if (!rect.width || !rect.height) return false;
		const style = getComputedStyle(el);
		return style.visibility !== 'hidden' && style.display !== 'none';
	};
	const text = (input) => ['text', 'email', 'tel', ''].includes(input.type);
	const named = (input) =>
		text(input) &&
		(/username|email/.test(input.autocomplete) || input.type === 'email' || /user|login|email|account|identifier/i.test(input.name + ' ' + input.id));
	const fields = (el) => [...(el.form || document).querySelectorAll('input')].filter(visible);
	const before = (el) => {
		const list = fields(el);
		return list.slice(0, list.indexOf(el)).reverse().find(text);
	};
	const all = [...document.querySelectorAll('input')].filter(visible);
	const active = document.activeElement;
	const focused = all.includes(active) && (active.type === 'password' || text(active)) ? active : undefined;
	let password;
	if (focused && focused.type === 'password') password = focused;
	else if (focused) {
		const list = fields(focused);
		password = list.slice(list.indexOf(focused) + 1).find((input) => input.type === 'password');
	} else {
		const passwords = all.filter((input) => input.type === 'password');
		password = passwords.find((input) => input.autocomplete !== 'new-password') || passwords[0];
	}
	const username = password ? before(password) : focused && named(focused) ? focused : focused ? undefined : all.find(named);
	if (username) username.setAttribute('data-agent-fill', 'username');
	if (password) password.setAttribute('data-agent-fill', 'password');
	return { username: Boolean(username), password: Boolean(password) };
})()`;

// Runs in the top page, or in the frame's private world when the form is inside a frame; both
// see the same fields.
function run(tab: BrowserTab, frame: FrameWorld | undefined, code: string): Promise<unknown> {
	return frame ? evaluate(tab, frame, code, true) : tab.view.webContents.executeJavaScript(code, true);
}

// Selects what the field holds first, so the value replaces it instead of being added to it. The
// field is focused and filled in one script, so another frame cannot take the focus in between.
async function type(
	tab: BrowserTab,
	frame: FrameWorld | undefined,
	which: 'username' | 'password',
	value: string,
	fits: (url: string) => boolean
): Promise<boolean> {
	await still(tab, frame, fits);
	const at = new URL(frame?.url ?? tab.view.webContents.mainFrame.url).origin;
	if (which === 'password') tab.filled = true;
	return (await run(
		tab,
		frame,
		`(() => {
			if (location.origin !== ${JSON.stringify(at)}) return false;
			const el = document.querySelector('[data-agent-fill="${which}"]');
			if (!el) return false;
			el.focus();
			el.select();
			return document.activeElement === el && document.execCommand('insertText', false, ${JSON.stringify(value)});
		})()`
	)) as boolean;
}

// The password is read from the sealed store here and inserted straight into the field.
// It is never returned to the renderer, and the tab is marked so the agent cannot script-read it.
export async function fillLogin(tab: BrowserTab, id: string, frame?: FrameWorld): Promise<boolean> {
	if (tab.scripted || tab.family?.has(origin(tab, frame)))
		throw new Error('Saved passwords are not filled on this page because a script was run here or in a window linked to it. Reload the page or open it in a new tab first.');
	const login = secretFor(id);
	if (!login) throw new Error('That saved password is no longer available.');
	try {
		// Re-check the tab's real address here, not the page's own report, before using the secret.
		const fits = (url: string): boolean => canFill(login.url, url);
		if (!fits(frame?.url ?? tab.view.webContents.getURL()))
			throw new Error('This saved password is for a different, secure site.');
		const found = (await run(tab, frame, LOCATE)) as { username: boolean; password: boolean };
		if (!found.username && !found.password) throw new Error('No sign-in field is visible on this page.');
		const named = found.username && login.username !== '' && (await type(tab, frame, 'username', login.username, fits));
		const typed = found.password && (await type(tab, frame, 'password', login.password.toString('utf8'), fits));
		if (typed) {
			markUsed(id);
			drop(tab);
			paneEvents.emit('change');
		}
		if (found.password ? !typed : !named) throw new Error(words().fillRefused);
	} finally {
		login.password.fill(0);
	}
	await run(tab, frame, `for (const el of document.querySelectorAll('[data-agent-fill]')) el.removeAttribute('data-agent-fill')`);
	return true;
}
