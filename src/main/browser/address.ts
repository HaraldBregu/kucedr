import type { BrowserAddress, BrowserAddressField } from '../../shared/browser_import';
import type { BrowserTab, FrameWorld } from '../agent/tools/web/browser/pane';
import { evaluate } from '../agent/tools/web/browser/frames';
import { listAddresses } from './addresses';
import { ADDRESS_KIND } from './kind';
import { secure } from './passwords';
import { still } from './still';
import { phrase } from '../phrase';

// A private world of its own, so the page cannot redirect the fill into other fields.
const WORLD = 4120;

// Tags each visible address field of the form the user is in, with its kind. A field that already
// holds a value is left as it is, except the one the user is in.
const LOCATE = `(() => {
	const kind = ${ADDRESS_KIND};
	for (const el of document.querySelectorAll('[data-agent-address]')) el.removeAttribute('data-agent-address');
	const focused = document.activeElement;
	const visible = (el) => {
		if (el === focused) return true;
		const rect = el.getBoundingClientRect();
		let right = rect.right + scrollX;
		let bottom = rect.bottom + scrollY;
		for (let box = el.parentElement; box && box !== document.scrollingElement; box = box.parentElement) {
			right += box.scrollLeft;
			bottom += box.scrollTop;
		}
		return (
			rect.width >= 4 &&
			rect.height >= 4 &&
			right > 0 &&
			bottom > 0 &&
			el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
		);
	};
	const found = [];
	for (const el of ((focused && focused.form) || document).querySelectorAll('input, select, textarea')) {
		const k = visible(el) && !el.disabled && !el.readOnly ? kind(el) : '';
		if (!k || (el !== focused && el.value && !(el instanceof HTMLSelectElement))) continue;
		el.setAttribute('data-agent-address', String(found.length));
		found.push({ kind: k, select: el instanceof HTMLSelectElement, focused: el === focused });
	}
	return JSON.stringify(found);
})()`;

function value(address: BrowserAddress, kind: string): string {
	const [given = '', ...family] = (address.name ?? '').split(/\s+/);
	if (kind === 'given') return given;
	if (kind === 'family') return family.join(' ');
	return address[kind as BrowserAddressField] ?? '';
}

export async function fillAddress(tab: BrowserTab, id: string, frame?: FrameWorld): Promise<void> {
	const address = listAddresses().find((entry) => entry.id === id);
	if (!address) throw new Error(phrase('addressGone'));
	const url = frame?.url ?? tab.view.webContents.mainFrame.url;
	if (!secure(url)) throw new Error(phrase('addressSecureOnly'));
	const { origin } = new URL(url);
	const run = (code: string): Promise<unknown> =>
		frame ? evaluate(tab, frame, code, true) : tab.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true);
	const fields = JSON.parse((await run(LOCATE)) as string) as { kind: string; select: boolean; focused: boolean }[];
	for (const [index, field] of fields.entries()) {
		const text = value(address, field.kind);
		if (!text) continue;
		const target = `document.querySelector('[data-agent-address="${index}"]')`;
		if (field.select) {
			// The option whose value or label is the saved text, as the page would set it itself.
			await run(`(() => {
				if (location.origin !== ${JSON.stringify(origin)}) return;
				const el = ${target};
				const want = ${JSON.stringify(text.toLowerCase())};
				const option = el && [...el.options].find((o) => o.value.toLowerCase() === want || o.text.trim().toLowerCase() === want);
				if (!option) return;
				el.value = option.value;
				el.dispatchEvent(new Event('input', { bubbles: true }));
				el.dispatchEvent(new Event('change', { bubbles: true }));
			})()`);
			continue;
		}
		await still(tab, frame, (now) => now.startsWith(`${origin}/`));
		await run(`(() => {
			if (location.origin !== ${JSON.stringify(origin)}) return;
			const el = ${target};
			if (!el) return;
			el.focus();
			el.select();
			if (document.activeElement === el) document.execCommand('insertText', false, ${JSON.stringify(text)});
		})()`);
	}
	const start = fields.findIndex((field) => field.focused);
	await run(`(() => {
		${start >= 0 ? `document.querySelector('[data-agent-address="${start}"]')?.focus();` : ''}
		for (const el of document.querySelectorAll('[data-agent-address]')) el.removeAttribute('data-agent-address');
	})()`);
}
