import type { PaneDownload } from './pane';

// A download the user agreed to that still runs, or broke off and can be tried again.
export function unfinished({ state, retry }: PaneDownload): boolean {
	return state === 'saving' || retry === true;
}
