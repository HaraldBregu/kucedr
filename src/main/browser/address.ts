import type { BrowserAddress, BrowserAddressField } from '../../shared/browser_import';
import type { BrowserTab, FrameWorld } from '../agent/tools/web/browser/pane';
import { evaluate } from '../agent/tools/web/browser/frames';
import { listAddresses } from './addresses';
import { ADDRESS_KIND } from './kind';
import { secure } from './passwords';

// A private world of its own, so the page cannot redirect the fill into other fields.
const WORLD = 4119;

// Tags each visible address field of the form the user is in, with its kind. A field that already
// holds a value is left as it is, except the one the user is in.
const LOCATE = `(() => {
	const kind = ${ADDRESS_KIND};
	for (const el of document.querySelectorAll('[data-kucedr-address]')) el.removeAttribute('data-kucedr-address');
	const visible = (el) => {
		const rect = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
	};
	const focused = document.activeElement;
	const found = [];
	for (const el of ((focused && focused.form) || document).querySelectorAll('input, select, textarea')) {
		const k = visible(el) && !el.disabled && !el.readOnly ? kind(el) : '';
		if (!k || (el !== focused && el.value && !(el instanceof HTMLSelectElement))) continue;
		el.setAttribute('data-kucedr-address', String(found.length));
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
	if (!address) throw new Error('That address is no longer saved.');
	if (!secure(frame?.url ?? tab.view.webContents.getURL())) throw new Error('Addresses are only filled on secure pages.');
	const run = (code: string): Promise<unknown> =>
		frame ? evaluate(tab, frame, code) : tab.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true);
	const fields = JSON.parse((await run(LOCATE)) as string) as { kind: string; select: boolean; focused: boolean }[];
	for (const [index, field] of fields.entries()) {
		const text = value(address, field.kind);
		if (!text) continue;
		const target = `document.querySelector('[data-kucedr-address="${index}"]')`;
		if (field.select) {
			// The option whose value or label is the saved text, as the page would set it itself.
			await run(`(() => {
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
		const focused = (await run(`(() => { const el = ${target}; if (!el) return false; el.focus(); el.select(); return true; })()`)) as boolean;
		if (focused) await tab.view.webContents.debugger.sendCommand('Input.insertText', { text }, frame?.session);
	}
	const start = fields.findIndex((field) => field.focused);
	await run(`(() => {
		${start >= 0 ? `document.querySelector('[data-kucedr-address="${start}"]')?.focus();` : ''}
		for (const el of document.querySelectorAll('[data-kucedr-address]')) el.removeAttribute('data-kucedr-address');
	})()`);
}
