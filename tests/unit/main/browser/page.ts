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
	Object.defineProperty(window, 'crypto', { value: webcrypto });
	Object.assign(window, { TextEncoder });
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
		host: { webContents: { send: sent } },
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
