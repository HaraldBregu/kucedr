import { EventEmitter } from 'node:events';
import { webcrypto } from 'node:crypto';
import { JSDOM, VirtualConsole } from 'jsdom';
import type { BrowserTab } from '../../../../src/main/agent/tools/web/browser/pane';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';

type Impl = { isTrusted: boolean; _dispatch(event: Impl): boolean };

const { implForWrapper: impl } = jest.requireActual<{ implForWrapper(wrapper: object): Impl }>('jsdom/lib/generated/idl/webidl2js-internals.js');
const open = new Set<JSDOM>();

export function openPage(url: string, html: string) {
	const lines: string[] = [];
	const scripts: string[] = [];
	const virtualConsole = new VirtualConsole();
	virtualConsole.on('debug', (line: string) => lines.push(line));
	const dom = new JSDOM(html, { url, runScripts: 'outside-only', virtualConsole });
	open.add(dom);
	const { window } = dom;
	const { document } = window;
	const trusted = (target: object, event: Event): void => {
		impl(event).isTrusted = true;
		impl(target)._dispatch(impl(event));
	};
	const away = (element: Element): boolean => element.closest('[data-away]') !== null;
	// jsdom draws nothing: the page tells its observers what they would see, at a time of its own.
	let clock = 1000;
	const watching = new Map<object, { told: (entries: object[]) => void; box?: string }>();
	class Observer {
		constructor(private readonly told: (entries: object[]) => void) {}
		observe = (_target: Element, options?: { box?: string }): void => void watching.set(this, { told: this.told, box: options?.box });
		disconnect = (): void => void watching.delete(this);
	}
	const look = (isVisible: boolean, width = 300): void => {
		for (const { told } of [...watching.values()]) told([{ isVisible, time: clock, devicePixelContentBoxSize: [{ inlineSize: width }] }]);
	};
	// A zoom leaves the size in CSS pixels as it is, so only an observer of the painted size hears of it.
	const zoom = (ratio: number): void => {
		Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: ratio });
		for (const { told, box } of [...watching.values()])
			if (box === 'device-pixel-content-box') told([{ devicePixelContentBoxSize: [{ inlineSize: 300 * ratio }] }]);
	};
	Object.defineProperty(window, 'crypto', { value: webcrypto });
	Object.defineProperty(window, 'performance', { value: { now: () => clock } });
	Object.assign(window, { TextEncoder, IntersectionObserver: Observer, ResizeObserver: Observer });
	Object.assign(window.HTMLElement.prototype, { showPopover: () => undefined });
	Object.assign(window.Element.prototype, {
		getBoundingClientRect(this: Element) {
			const size = away(this) ? 0 : 20;
			return { left: 0, top: 0, right: size, bottom: size, width: size, height: size };
		},
		checkVisibility(this: Element) {
			return !away(this);
		},
		scrollIntoView: () => undefined,
	});
	const type = (text: string, element = document.activeElement as HTMLInputElement): void => {
		trusted(element, new window.InputEvent('beforeinput', { bubbles: true, data: text }));
		element.value = text;
		trusted(element, new window.InputEvent('input', { bubbles: true, data: text }));
	};
	document.execCommand = jest.fn((command: string, _ui?: boolean, value?: string) => {
		const element = document.activeElement as HTMLInputElement;
		if (command !== 'insertText' || element.readOnly) return false;
		type(value ?? '', element);
		return true;
	});
	const state = { url };
	const run = async (code: string): Promise<unknown> => {
		scripts.push(code);
		return window.eval(code);
	};
	const sent = jest.fn();
	const contents = Object.assign(new EventEmitter(), {
		getURL: () => state.url,
		mainFrame: { get url() { return state.url; } },
		isDestroyed: () => false,
		executeJavaScript: jest.fn(run),
		executeJavaScriptInIsolatedWorld: jest.fn((_world: number, [{ code }]: { code: string }[]) => run(code)),
		debugger: { sendCommand: jest.fn(async () => null) },
	});
	const tab = {
		id: 't1',
		chat: 'chat',
		route: 'direct',
		view: { webContents: contents },
		host: { isDestroyed: () => false, webContents: { send: sent } },
		workspace: resolveWorkspace('default'),
		blocked: [],
		logs: [],
	} as unknown as BrowserTab;
	return {
		tab,
		window,
		document,
		contents,
		lines,
		scripts,
		sent,
		type,
		look,
		zoom,
		wait: (ms: number): void => void (clock += ms),
		stand: (): void => {
			look(true);
			clock += 1000;
		},
		at: (next: string): void => void (state.url = next),
		field: <T extends HTMLElement = HTMLInputElement>(selector: string): T => document.querySelector<T>(selector)!,
		press: (key: string, options: object = {}): void =>
			trusted(document.activeElement!, new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })),
		fire: (element: Element, name: string): void => trusted(element, new window.MouseEvent(name, { bubbles: true, cancelable: true })),
		submit: (form: string): void => trusted(document.querySelector(form)!, new window.Event('submit', { bubbles: true, cancelable: true })),
	};
}

export function closePages(): void {
	for (const dom of open) dom.window.close();
	open.clear();
}
