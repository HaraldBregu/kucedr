import type { DownloadItem, Event, WebContents } from 'electron';
import { tabFor } from './owner';
import { BROWSER_TIMEOUT_MS as NAVIGATION_TIMEOUT_MS, TOR_TIMEOUT_MS as TOR_NAVIGATION_TIMEOUT_MS } from './limits';
import { phrase } from '../../../../phrase';

export function settle(contents: WebContents, start: () => void, signal?: AbortSignal): Promise<void> {
	const timeout = tabFor(contents)?.route === 'tor' ? TOR_NAVIGATION_TIMEOUT_MS : NAVIGATION_TIMEOUT_MS;
	const { session } = contents;
	return new Promise<void>((resolve, reject) => {
		const done = (error?: unknown): void => {
			clearTimeout(timer);
			contents.off('dom-ready', ready);
			contents.off('did-navigate-in-page', ready);
			contents.off('did-fail-load', failed);
			contents.off('destroyed', closed);
			session.off('will-download', held);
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
			if (isMainFrame && code !== -3) done(new Error(phrase('pageNotLoaded', { url, description: description || code })));
		};
		const held = (_event: Event, _item: DownloadItem, source: WebContents): void => {
			if (source === contents) done();
		};
		const closed = (): void => done(new Error(phrase('tabWasClosed')));
		const aborted = (): void => {
			contents.stop();
			done(signal?.reason ?? new Error('Aborted'));
		};
		const timer = setTimeout(() => done(new Error(phrase('navigationTimedOut'))), timeout);
		contents.on('dom-ready', ready);
		contents.on('did-navigate-in-page', ready);
		contents.on('did-fail-load', failed);
		contents.on('destroyed', closed);
		session.on('will-download', held);
		signal?.addEventListener('abort', aborted, { once: true });
		start();
	});
}
