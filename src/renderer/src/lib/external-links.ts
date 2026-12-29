export function isExternalHref(href: string | undefined): boolean {
	if (!href) return false;
	return /^(https?:|mailto:)/i.test(href);
}

export function openExternalUrl(url: string): Promise<void> {
	return window.app.openExternalUrl(url);
}

import type { MouseEvent } from 'react';
import { openWebLink } from './weblink';

export function handleExternalLinkClick(
	event: MouseEvent<HTMLElement>,
	href = event.currentTarget.getAttribute('href') ?? ''
): void {
	if (/^#(?!\/)/.test(href)) {
		event.preventDefault();
		let name = href.slice(1);
		try {
			name = decodeURIComponent(name);
		} catch {
			name = href.slice(1);
		}
		const id = `[id="${CSS.escape(name)}"]`;
		for (let scope = (event.target as Element).parentElement; scope; scope = scope.parentElement) {
			const target = scope.querySelector(id);
			if (!target) continue;
			target.scrollIntoView();
			return;
		}
		return;
	}
	if (!isExternalHref(href)) return;
	event.preventDefault();
	openWebLink(href);
}
