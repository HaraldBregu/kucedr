import { globSync } from 'node:fs';
import path from 'node:path';
import { TextDecoder, TextEncoder } from 'node:util';

Object.assign(globalThis, {
	TextDecoder: globalThis.TextDecoder ?? TextDecoder,
	TextEncoder: globalThis.TextEncoder ?? TextEncoder,
	// Vite's import.meta.glob, as the vite-env-transform rewrites it: the files a
	// pattern matches, each mapped to the static asset stub.
	__VITE_GLOB__: (pattern: string) =>
		Object.fromEntries(
			globSync(pattern.replace(/^@resources\//, 'resources/'), { cwd: path.resolve(__dirname, '../..') }).map(
				(file) => [`/${file}`, 'file-mock']
			)
		),
});

// jsdom implements none of these; components read prefers-color-scheme and watch
// sizes on mount and scroll the active option into view.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
	Object.defineProperty(window, 'matchMedia', {
		configurable: true,
		writable: true,
		value: (query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
			addListener: () => undefined,
			removeListener: () => undefined,
			dispatchEvent: () => false,
		}),
	});
}

if (typeof window !== 'undefined' && typeof window.ResizeObserver !== 'function') {
	window.ResizeObserver = class {
		observe(): void { return undefined; }
		unobserve(): void { return undefined; }
		disconnect(): void { return undefined; }
	};
}

if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
	Element.prototype.scrollIntoView = function scrollIntoView(): void {
		return undefined;
	};
}
