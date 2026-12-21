import { APP_EVENTS } from './events';

export const BOT_HREF = '#bot-';

export function openMention(href: string | null | undefined): boolean {
	if (!href?.startsWith(BOT_HREF)) return false;
	window.dispatchEvent(new CustomEvent(APP_EVENTS.openBot, { detail: href.slice(BOT_HREF.length) }));
	return true;
}
