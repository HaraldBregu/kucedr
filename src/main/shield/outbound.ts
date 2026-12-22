const OUTBOUND = new Set([
	'search_web',
	'fetch_web_page',
	'use_web_browser',
	'media',
	'bash',
	'process',
	'use_computer',
]);

// action: the call's action, since only these of the bot tool hand text to a bot.
export function outbound(id: string, action?: unknown): boolean {
	return OUTBOUND.has(id) || (id === 'bot' && (action === 'send' || action === 'type')) || id.startsWith('mcp__') || id.startsWith('mdl__');
}
