import type { WebContents } from 'electron';
import { tabFor } from './owner';

export function top(contents: WebContents): string {
	const url = contents.getURL().replace(/^blob:/i, '');
	return /^https?:/i.test(url) ? url : (tabFor(contents)?.opener ?? '');
}
