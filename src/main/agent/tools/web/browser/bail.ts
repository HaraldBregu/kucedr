import type { BrowserTab } from './pane';

export async function bail<T>(run: (watch: (tab: BrowserTab) => void) => Promise<T>, signal?: AbortSignal): Promise<T> {
	const ended = Promise.withResolvers<never>();
	const offs: (() => void)[] = [];
	const watch = (tab: BrowserTab): void => {
		const contents = tab.view.webContents;
		const closed = (): void => ended.reject(new Error('This tab was closed.'));
		const crashed = (_event: unknown, { reason }: { reason: string }): void => {
			if (reason !== 'clean-exit') ended.reject(new Error('This page crashed. Use action "navigate" with reload first.'));
		};
		contents.once('destroyed', closed);
		contents.once('render-process-gone', crashed);
		offs.push(() => {
			contents.off('destroyed', closed);
			contents.off('render-process-gone', crashed);
		});
	};
	const aborted = (): void => ended.reject(signal?.reason);
	signal?.addEventListener('abort', aborted, { once: true });
	try {
		return await Promise.race([run(watch), ended.promise]);
	} finally {
		signal?.removeEventListener('abort', aborted);
		for (const off of offs) off();
	}
}
