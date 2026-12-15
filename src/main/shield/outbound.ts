const OUTBOUND = new Set([
	'search_web',
	'fetch_web_page',
	'use_web_browser',
	'media',
	'create_image',
	'create_video',
	'create_sound',
	'bash',
	'process',
	'use_computer',
]);

// action: the call's action, since only a send of the bot tool hands text to a bot.
export function outbound(id: string, action?: unknown): boolean {
	return OUTBOUND.has(id) || (id === 'bot' && action === 'send') || id.startsWith('mcp__') || id.startsWith('mdl__');
}
