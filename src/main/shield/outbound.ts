const OUTBOUND = new Set([
	'search_web',
	'fetch_web_page',
	'use_web_browser',
	'media',
	'bash',
	'process',
	'use_computer',
	'agent',
]);

// action: the call's action, since only a send of the application tool hands text to a bot.
export function outbound(id: string, action?: unknown): boolean {
	return OUTBOUND.has(id) || (id === 'application' && action === 'send') || id.startsWith('mcp__') || id.startsWith('mdl__');
}
