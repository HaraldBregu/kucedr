import { matchLogins } from '../../../../browser/passwords';
import { fillOrUnlock } from '../../../../browser/unlock';
import { fillAddress } from '../../../../browser/address';
import { confirmFrame } from '../../../../browser/embed';
import { listAddresses } from '../../../../browser/addresses';
import { ADDRESS_KIND } from '../../../../browser/kind';
import { secure } from '../../../../browser/passwords';
import { forgetFormValue, formValues } from '../../../../browser/forms';
import { randomBytes } from 'node:crypto';
import { BrowserChannels } from '../../../../../shared/ipc_channels_definitions';
import { CAPTURE_PREFIX } from './capture';
import { evaluate, frameWorlds } from './frames';
import { acting, type BrowserTab, type FrameWorld } from './pane';
import { phrase } from '../../../../phrase';

export const WORLD = 4118;

function hostOf(url: string): string {
	try {
		return new URL(url).host;
	} catch {
		return url;
	}
}

// Runs in a private script world the page cannot reach. It watches the user's own focus on
// login fields and draws a suggestions list in a closed shadow root under the field. The page
// cannot read the list, and a choice is accepted only from a trusted (real) key or click.
// The main process polls `probe`, supplies the usernames to show, and does the filling.
const KEY_ICON =
	'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/></svg>';

const ADDRESS_ICON =
	'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';

const SCRIPT = `((payloadJson) => {
	if (!window.__kucedrAutofill) {
		const af = (window.__kucedrAutofill = { seq: 0, req: null, pick: null, all: [], items: [], active: -1, open: false, el: null, mode: 'login' });
		const host = document.createElement('div');
		host.style.cssText = 'position:fixed;z-index:2147483647;left:0;top:0;pointer-events:none';
		const root = host.attachShadow({ mode: 'closed' });
		root.innerHTML =
			'<style>' +
			':host{all:initial}' +
			'.box{all:initial;' +
			'position:fixed;box-sizing:border-box;width:300px;max-width:min(420px,calc(100vw - 16px));background:#fff;color:#18181b;' +
			'border:1px solid #e4e4e7;border-radius:12px;padding:4px;pointer-events:auto;' +
			'box-shadow:0 12px 32px rgba(0,0,0,.14),0 2px 6px rgba(0,0,0,.06);' +
			'font:13px/1.25 system-ui,sans-serif;' +
			'animation:in .12s ease-out;user-select:none}' +
			'.box:not(:popover-open){display:none}' +
			'@keyframes in{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}' +
			'.list{max-height:232px;overflow-y:auto;scrollbar-width:thin}' +
			'.row{display:flex;align-items:center;gap:10px;padding:6px 8px;border-radius:8px;cursor:default}' +
			'.row.on{background:rgba(24,24,27,.06)}' +
			'.icon{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:7px;background:#f4f4f5;color:#71717a}' +
			'.text{min-width:0;flex:1}' +
			'.name,.site{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
			'.name{font-weight:500}' +
			'.site{margin-top:1px;font-size:11.5px;color:#71717a}' +
			'.dots{flex:none;color:#71717a;letter-spacing:1px;font-size:11px}' +
			'.sep{height:1px;margin:4px 6px;background:#e4e4e7}' +
			'.foot{color:#71717a;padding:7px 8px}' +
			'.del{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:6px;color:#71717a;font-size:15px;line-height:1}' +
			'.del:hover{background:#f4f4f5;color:#18181b}' +
			'@media (prefers-color-scheme: dark){.box{background:#1c1c1f;color:#f4f4f5;border-color:#2e2e33;box-shadow:0 12px 32px rgba(0,0,0,.5)}' +
			'.row.on{background:rgba(255,255,255,.07)}.icon,.del:hover{background:#27272a}.icon,.site,.dots,.foot,.del{color:#a1a1aa}.sep{background:#2e2e33}.del:hover{color:#f4f4f5}}' +
			'</style><div class="box" popover="manual" role="listbox" aria-label="Saved passwords"></div>';
		af.box = root.querySelector('.box');
		// The page can cover, shrink or move the list, so a choice counts only after a moment in plain sight in one place.
		// Its colours are written out: a page can register custom properties and turn them into nothing.
		let seen = 0;
		let width = 0;
		let spot = '';
		const sight = new IntersectionObserver(
			(entries) => { const last = entries[entries.length - 1]; seen = last.isVisible ? last.time : 0; },
			{ trackVisibility: true, delay: 100, threshold: 0.5 }
		);
		const moved = () => { if (seen) seen = performance.now(); };
		const size = new ResizeObserver(([entry]) => {
			const painted = entry.devicePixelContentBoxSize[0].inlineSize;
			if (painted !== width) moved();
			width = painted;
		});
		// A frame is judged as a whole there, so what goes into one is asked for outside the page instead.
		const inSight = () => (window !== top && af.mode !== 'form') || (width > 150 * devicePixelRatio && seen > 0 && performance.now() - seen > 300);
		af.addressKind = ${ADDRESS_KIND};
		const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
		const nameHints = /user|login|email|e-mail|account|identifier|phone|tel/i;
		af.isLogin = (el) => {
			if (!(el instanceof HTMLInputElement)) return false;
			if (el.type === 'password') return true;
			if (!['text', 'email', 'tel', ''].includes(el.type)) return false;
			const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
			if (/username|email|tel/.test(ac)) return true;
			if (ac === 'off' && el.type === 'text') { /* still allow by name */ }
			const hinted = nameHints.test([el.name, el.id, el.getAttribute('aria-label'), el.placeholder].join(' '));
			const isText = (input) => ['text', 'email', 'tel', ''].includes(input.type);
			const fields = [...(el.form || document).querySelectorAll('input')].filter(visible);
			const password = fields.findIndex((input, i) => i > fields.indexOf(el) && input.type === 'password');
			// with a password field after it: a field named like a username, or the one right before the password
			if (password >= 0) return hinted || fields.slice(0, password).reverse().find(isText) === el;
			// a sign-in split over two pages: the only text field of its form, or of the page when there
			// is no form, so plain search boxes are ignored
			return hinted && fields.filter(isText).length === 1;
		};
		// An ordinary text field whose earlier values are worth suggesting: named, not a login,
		// and not a card, one-time code or a field the site asked browsers not to remember.
		af.fieldName = (el) => {
			if (!(el instanceof HTMLInputElement) || !['text', 'email', 'tel', 'search', 'url', ''].includes(el.type)) return '';
			const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
			const formOff = (el.form?.getAttribute('autocomplete') || '').toLowerCase() === 'off';
			if (ac === 'off' || (!ac && formOff) || /cc-|one-time-code|password/.test(ac) || af.isLogin(el)) return '';
			return (el.name || el.id || '').slice(0, 100);
		};
		// Below the field, or above it when there is no room; kept inside the window.
		af.position = () => {
			if (!af.el || !af.el.isConnected) return af.hide();
			const r = af.el.getBoundingClientRect();
			af.box.style.width = Math.max(300, r.width) + 'px';
			const w = af.box.offsetWidth;
			const h = af.box.offsetHeight;
			const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
			const below = r.bottom + 6;
			const near = below + h > innerHeight - 8 && r.top - 6 - h > 8 ? r.top - 6 - h : below;
			const top = r.top < innerHeight ? Math.min(near, Math.max(8, innerHeight - h - 8)) : near;
			if (spot !== left + ' ' + top) moved();
			spot = left + ' ' + top;
			af.box.style.left = left + 'px';
			af.box.style.top = top + 'px';
		};
		// Rows are the matching logins, then "Manage passwords"; the last index is that footer.
		af.render = () => {
			if (af.mode === 'form') {
				af.box.innerHTML =
					'<div class="list">' +
					af.items
						.map(
							(it, i) =>
								'<div class="row' + (i === af.active ? ' on' : '') + '" role="option" data-i="' + i + '">' +
								'<span class="text"><span class="name">' + esc(it.label) + '</span></span>' +
								'<span class="del" role="button" aria-label="Remove" title="Remove" data-del="' + i + '">×</span></div>'
						)
						.join('') +
					'</div>';
				af.box.querySelector('.row.on')?.scrollIntoView({ block: 'nearest' });
				return;
			}
			if (af.mode === 'address') {
				af.box.innerHTML =
					'<div class="list">' +
					af.items
						.map(
							(it, i) =>
								'<div class="row' + (i === af.active ? ' on' : '') + '" role="option" data-i="' + i + '">' +
								'<span class="icon">${ADDRESS_ICON}</span>' +
								'<span class="text"><span class="name">' + esc(it.label) + '</span><span class="site">' + esc(it.detail) + '</span></span></div>'
						)
						.join('') +
					'</div>';
				af.box.querySelector('.row.on')?.scrollIntoView({ block: 'nearest' });
				return;
			}
			af.box.innerHTML =
				'<div class="list">' +
				af.items
					.map(
						(it, i) =>
							'<div class="row' + (i === af.active ? ' on' : '') + '" role="option" data-i="' + i + '">' +
							'<span class="icon">${KEY_ICON}</span>' +
							'<span class="text"><span class="name">' + esc(it.label) + '</span><span class="site">' + esc(it.detail) + '</span></span>' +
							'<span class="dots">••••••</span></div>'
					)
					.join('') +
				'</div><div class="sep"></div>' +
				'<div class="row foot' + (af.active === af.items.length ? ' on' : '') + '" role="option" data-i="' + af.items.length + '">Manage passwords…</div>';
			af.box.querySelector('.row.on:not(.foot)')?.scrollIntoView({ block: 'nearest' });
		};
		af.show = () => {
			if (!af.items.length) return af.close();
			if (!host.isConnected) {
				(af.el?.closest(':modal, :popover-open') ?? document.documentElement).appendChild(host);
				af.box.showPopover();
				sight.observe(af.box);
				size.observe(af.box, { box: 'device-pixel-content-box' });
			}
			af.open = true;
			af.render();
			af.position();
		};
		// Typing in the username field narrows the list to names that contain the text. A value
		// the field already held when it was focused does not.
		af.filter = () => {
			const text = af.typed && af.el && af.el.type !== 'password' ? af.el.value.trim().toLowerCase() : '';
			af.items = !text
				? af.all
				: af.mode === 'form'
					? af.all.filter((it) => it.label.toLowerCase().startsWith(text) && it.label.toLowerCase() !== text)
					: af.all.filter((it) => it.label.toLowerCase().includes(text));
			af.active = -1;
			af.show();
		};
		af.apply = (items) => {
			af.all = items;
			if (!items.length) return af.hide();
			af.filter();
		};
		af.close = () => {
			af.open = false;
			sight.disconnect();
			size.disconnect();
			seen = 0;
			host.remove();
		};
		af.hide = () => {
			af.close();
			af.req = null;
			af.el = null;
			af.all = [];
			af.items = [];
		};
		af.move = (d) => {
			const count = af.items.length + (af.mode === 'login' ? 1 : 0);
			af.active = af.active < 0 ? (d > 0 ? 0 : count - 1) : (af.active + d + count) % count;
			af.render();
		};
		af.choose = (i) => {
			if (!inSight()) return;
			if (af.mode === 'form') {
				const el = af.el;
				const value = af.items[i] && af.items[i].label;
				af.close();
				if (!el || value === undefined) return;
				Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
				el.dispatchEvent(new Event('input', { bubbles: true }));
				el.dispatchEvent(new Event('change', { bubbles: true }));
				return;
			}
			af.pick = af.mode === 'login' && i === af.items.length ? 'manage' : af.all.indexOf(af.items[i]);
			af.hide();
		};
		// Removing a value takes it out of the list here and asks main to forget it.
		af.remove = (i) => {
			const item = af.items[i];
			if (!item) return;
			af.pick = { remove: item.label };
			af.all = af.all.filter((it) => it !== item);
			if (!af.all.length) return af.close();
			af.filter();
		};
		document.addEventListener(
			'focusin',
			(e) => {
				// The rows belong to the field they were shown for: with a new focus they would go into another one.
				if (e.target !== host) af.hide();
				if (af.isLogin(e.target)) { af.el = e.target; af.mode = 'login'; af.typed = false; af.seq += 1; af.req = { origin: location.origin }; }
				else if (af.fieldName(e.target) || (e.target instanceof HTMLInputElement && af.addressKind(e.target))) {
					af.el = e.target; af.mode = 'form'; af.typed = false; af.seq += 1;
					af.req = { origin: location.origin, field: af.fieldName(e.target), kind: af.addressKind(e.target) };
				}
			},
			true
		);
		const entered = new WeakMap();
		let edited = null;
		document.addEventListener('beforeinput', (e) => { if (e.isTrusted) edited = e.target; }, true);
		document.addEventListener(
			'input',
			(e) => {
				if (!e.isTrusted) return;
				if (e.target instanceof HTMLInputElement && e.target === edited) entered.set(e.target, e.target.value);
				edited = null;
				if (e.target === af.el && af.all.length) { af.typed = true; af.filter(); }
			},
			true
		);
		document.addEventListener(
			'mousedown',
			(e) => {
				if (e.isTrusted && e.target === af.el && !af.open && af.all.length) af.filter();
				else if (af.open && e.target !== host && e.target !== af.el) af.hide();
			},
			true
		);
		document.addEventListener('scroll', () => { if (af.open) af.position(); }, true);
		window.addEventListener('resize', () => { if (af.open) af.position(); });
		window.addEventListener('blur', () => af.hide());
		document.addEventListener(
			'keydown',
			(e) => {
				if (!af.open || !e.isTrusted) return;
				if (e.key === 'ArrowDown') { e.preventDefault(); af.move(1); }
				else if (e.key === 'ArrowUp') { e.preventDefault(); af.move(-1); }
				else if (e.key === 'Enter' && af.active >= 0) { e.preventDefault(); af.choose(af.active); }
				else if (e.key === 'Delete' && e.shiftKey && af.mode === 'form' && af.active >= 0) { e.preventDefault(); af.remove(af.active); }
				else if (e.key === 'Escape') { e.preventDefault(); af.close(); }
				else if (e.key === 'Tab') af.close();
			},
			true
		);
		af.box.addEventListener('mousemove', (e) => {
			const row = e.target.closest('[data-i]');
			if (row && Number(row.dataset.i) !== af.active) { af.active = Number(row.dataset.i); af.render(); }
		});
		af.box.addEventListener('mousedown', (e) => {
			e.preventDefault();
			if (!e.isTrusted) return;
			const del = e.target.closest('[data-del]');
			if (del) return af.remove(Number(del.dataset.del));
			const row = e.target.closest('[data-i]');
			if (row) af.choose(Number(row.dataset.i));
		});
		// When the user sends a form with a password typed in, report the origin, the username field
		// before it and the password to main, sealed with the key only main and this world know.
		const visible = (el) => {
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
		};
		const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
		af.send = (report) => {
			const data = new TextEncoder().encode(JSON.stringify(report));
			const iv = crypto.getRandomValues(new Uint8Array(12));
			crypto.subtle
				.encrypt({ name: 'AES-GCM', iv }, af.key, data)
				.then((sealed) => console.debug('${CAPTURE_PREFIX}' + b64(iv) + '.' + b64(new Uint8Array(sealed))))
				.catch(() => {});
		};
		af.capture = () => {
			if (!af.key) return;
			const inputs = [...document.querySelectorAll('input')].filter(visible);
			const password = inputs.find((el) => el.type === 'password' && el.value);
			if (!password || entered.get(password) !== password.value) return;
			const username = inputs
				.slice(0, inputs.indexOf(password))
				.reverse()
				.find((el) => ['text', 'email', 'tel', ''].includes(el.type) && el.value);
			af.send({ o: location.origin, u: username ? username.value : '', p: password.value });
		};
		// A form sent without a password: its ordinary fields' values, for form history.
		af.captureForm = (scope) => {
			if (!af.key || !scope) return;
			const inputs = scope instanceof HTMLInputElement ? [scope] : [...scope.querySelectorAll('input')];
			if (inputs.some((el) => el.type === 'password' && el.value)) return;
			const f = inputs
				.filter(visible)
				.map((el) => [af.fieldName(el), el.value.trim()])
				.filter(([name, value]) => name && value && value.length <= 200);
			if (f.length) af.send({ o: location.origin, f });
		};
		document.addEventListener('submit', (e) => { if (e.isTrusted) { af.capture(); af.captureForm(e.target); } }, true);
		// Sites that sign in from a script use a plain button or a link styled as one, so a click on
		// one that reads like signing in counts too; leaving the page with a password typed catches
		// the rest.
		const signIn = /log ?in|sign ?in|continue|next|submit|accedi|entra|avanti|continua/i;
		document.addEventListener(
			'click',
			(e) => {
				const button = e.isTrusted && e.target.closest && e.target.closest('button,input[type=submit],input[type=button],[role=button],a');
				if (!button) return;
				if (button.type === 'submit') { af.capture(); af.captureForm(button.form); }
				else if (signIn.test(button.value || button.textContent || button.getAttribute('aria-label') || '')) af.capture();
			},
			true
		);
		window.addEventListener('pagehide', (e) => { if (e.isTrusted) af.capture(); }, true);
		document.addEventListener(
			'keydown',
			(e) => {
				// An Enter that picked a suggestion is handled (default prevented), not a form being sent.
				if (e.isTrusted && !e.defaultPrevented && e.key === 'Enter' && e.target instanceof HTMLInputElement && !af.open) {
					af.capture();
					af.captureForm(e.target.form || e.target);
				}
			},
			true
		);
		af.poll = (payloadJson) => {
			const payload = payloadJson ? JSON.parse(payloadJson) : null;
			if (payload && payload.k && !af.key && crypto.subtle) {
				const raw = Uint8Array.from(atob(payload.k), (c) => c.charCodeAt(0));
				crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']).then((key) => { af.key = key; }, () => {});
			}
			if (payload && payload.items && payload.seq === af.seq) {
				if (payload.mode) af.mode = payload.mode;
				af.apply(payload.items);
			}
			const pick = af.pick;
			af.pick = null;
			const framed = document.activeElement instanceof HTMLIFrameElement;
			return JSON.stringify({ seq: af.seq, origin: af.req && af.req.origin, field: af.req && af.req.field, kind: af.req && af.req.kind, pick, keyed: Boolean(af.key), framed, focused: document.hasFocus(), y: Math.round(scrollY) });
		};
	}
	return window.__kucedrAutofill.poll(payloadJson);
})`;

interface State {
	seq: number;
	origin: string | null;
	field?: string | null;
	kind?: string | null;
	pick: number | 'manage' | { remove: string } | null;
	keyed: boolean;
	framed: boolean;
	focused: boolean;
	y: number;
}

// Per tab, per world (the top page, or a frame's document): the last focus seen and the login
// ids behind the list shown there.
const lastSeq = new WeakMap<BrowserTab, Map<string, number>>();
const shownItems = new WeakMap<BrowserTab, Map<string, { kind: 'login' | 'address'; ids: string[] }>>();

function of<T>(map: WeakMap<BrowserTab, Map<string, T>>, tab: BrowserTab): Map<string, T> {
	let inner = map.get(tab);
	if (!inner) map.set(tab, (inner = new Map()));
	return inner;
}

async function probe(tab: BrowserTab, frame: FrameWorld | undefined, push: string | null): Promise<State> {
	const payload = push === null ? 'null' : JSON.stringify(push);
	const run = (code: string): Promise<unknown> =>
		frame ? evaluate(tab, frame, code) : tab.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]);
	const json = ((await run(`window.__kucedrAutofill ? window.__kucedrAutofill.poll(${payload}) : null`)) ??
		(await run(`${SCRIPT}(${payload})`))) as string;
	return JSON.parse(json) as State;
}

const polling = new WeakSet<BrowserTab>();
const focus = new WeakMap<BrowserTab, string>();

export async function pollAutofill(tab: BrowserTab): Promise<void> {
	if (tab.view.webContents.isDestroyed() || polling.has(tab)) return;
	polling.add(tab);
	try {
		const top = await pollWorld(tab, undefined);
		if (top) tab.scroll = { url: tab.view.webContents.getURL(), y: top.y };
		// Every secure frame gets its world as soon as it loads, so it sees the user's first focus;
		// the frames are only asked for that focus while it is inside one of them, and once the
		// frame holding it is known, only that one.
		const frames = await frameWorlds(tab).catch(() => []);
		const installed = of(lastSeq, tab);
		const leaf = (state: State | null): boolean => Boolean(state?.focused && !state.framed);
		const held = top?.framed ? frames.find((frame) => frame.key === focus.get(tab)) : undefined;
		const kept = held !== undefined && leaf(await pollWorld(tab, held));
		if (!kept) focus.delete(tab);
		for (const frame of frames) {
			if (frame === held) continue;
			if (top?.framed && !kept) {
				if (leaf(await pollWorld(tab, frame))) focus.set(tab, frame.key);
			} else if (!installed.has(frame.key)) installed.set(frame.key, (await install(tab, frame))?.seq ?? 0);
		}
		for (const key of installed.keys()) if (key !== 'top' && !frames.some((frame) => frame.key === key)) installed.delete(key);
	} finally {
		polling.delete(tab);
	}
}

// Sets up the world and hands it the capture key, so a sign-in sent right away is still caught.
async function install(tab: BrowserTab, frame: FrameWorld | undefined): Promise<State | null> {
	const state = await probe(tab, frame, null).catch(() => null);
	if (state && !state.keyed) {
		tab.captureKey ??= randomBytes(32);
		await probe(tab, frame, JSON.stringify({ k: tab.captureKey.toString('base64') })).catch(() => undefined);
	}
	return state;
}

async function pollWorld(tab: BrowserTab, frame: FrameWorld | undefined): Promise<State | null> {
	const key = frame?.key ?? 'top';
	const state = await install(tab, frame);
	if (!state || (tab.chat && acting.has(tab.chat))) return state;
	if (state.pick === 'manage') {
		tab.host?.webContents.send(BrowserChannels.managePasswords, null);
		return state;
	}
	if (typeof state.pick === 'object' && state.pick !== null) {
		if (state.origin && state.field) forgetFormValue(state.origin, state.field, state.pick.remove);
		return state;
	}
	if (state.pick !== null) {
		const shown = of(shownItems, tab).get(key);
		const chosen = shown?.ids[state.pick];
		if (chosen && (!frame || (await confirmFrame(tab, frame, shown.kind).catch(() => false))))
			await (shown.kind === 'address' ? fillAddress(tab, chosen, frame) : fillOrUnlock(tab, chosen, frame)).then(
				() => undefined,
				() => undefined
			);
		return state;
	}
	if (state.seq === of(lastSeq, tab).get(key)) return state;
	of(lastSeq, tab).set(key, state.seq);
	if (state.field || state.kind) {
		// An address field on a secure page lists the saved addresses; with none saved, or on any
		// other field, the user's own earlier values for this field on this site.
		const addresses = state.kind && state.origin && secure(state.origin) ? listAddresses() : [];
		if (addresses.length) {
			of(shownItems, tab).set(key, { kind: 'address', ids: addresses.map((address) => address.id) });
			const items = addresses.map((address) => ({
				label: address.name || address.organization || address.email || address.tel || address.street || '',
				detail: [address.street, address.city].filter(Boolean).join(', ') || address.email || address.tel || '',
			}));
			await probe(tab, frame, JSON.stringify({ seq: state.seq, mode: 'address', items })).catch(() => undefined);
			return state;
		}
		const values = state.origin && state.field ? formValues(state.origin, state.field) : [];
		await probe(
			tab,
			frame,
			JSON.stringify({ seq: state.seq, mode: 'form', items: values.map((label) => ({ label })) })
		).catch(() => undefined);
		return state;
	}
	const logins = state.origin ? matchLogins(state.origin) : [];
	of(shownItems, tab).set(key, { kind: 'login', ids: logins.map((login) => login.id) });
	// Only names and sites go to the page's private world; ids and passwords stay in main.
	const items = logins.map((login) => ({
		label: login.username || hostOf(login.url),
		detail: login.savedFor ? phrase('loginSavedFor', { savedFor: login.savedFor }) : hostOf(login.url),
	}));
	// push right away so the list appears without waiting for the next poll
	await probe(tab, frame, JSON.stringify({ seq: state.seq, items })).catch(() => undefined);
	return state;
}

export function resetAutofill(tab: BrowserTab): void {
	lastSeq.delete(tab);
	shownItems.delete(tab);
	polling.delete(tab);
}
