import type { WebContents } from 'electron';
import { tabFor } from './owner';
import { BROWSER_TIMEOUT_MS as NAVIGATION_TIMEOUT_MS, TOR_TIMEOUT_MS as TOR_NAVIGATION_TIMEOUT_MS } from './limits';

export function settle(contents: WebContents, start: () => void, signal?: AbortSignal): Promise<void> {
	const timeout = tabFor(contents)?.route === 'tor' ? TOR_NAVIGATION_TIMEOUT_MS : NAVIGATION_TIMEOUT_MS;
	return new Promise<void>((resolve, reject) => {
		const done = (error?: unknown): void => {
			clearTimeout(timer);
			contents.off('dom-ready', ready);
			contents.off('did-navigate-in-page', ready);
			contents.off('did-fail-load', failed);
			contents.off('destroyed', closed);
			signal?.removeEventListener('abort', aborted);
			if (error) reject(error);
			else resolve();
		};
		const ready = (): void => done();
		const failed = (
			_event: unknown,
			code: number,
			description: string,
			url: string,
			isMainFrame: boolean
		): void => {
			if (isMainFrame && code !== -3) done(new Error(`Could not load ${url}: ${description || code}`));
		};
		const closed = (): void => done(new Error('This tab was closed.'));
		const aborted = (): void => {
			contents.stop();
			done(signal?.reason ?? new Error('Aborted'));
		};
		const timer = setTimeout(() => done(new Error('Navigation timed out.')), timeout);
		contents.on('dom-ready', ready);
		contents.on('did-navigate-in-page', ready);
		contents.on('did-fail-load', failed);
		contents.on('destroyed', closed);
		signal?.addEventListener('abort', aborted, { once: true });
		start();
	});
}
