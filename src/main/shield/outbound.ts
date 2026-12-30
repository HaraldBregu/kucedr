const OUTBOUND = new Set([
	'search_web',
	'fetch_web_page',
	'use_web_browser',
	'media',
	'bash',
	'process',
	'terminal',
	'channels',
	'setup',
	'board_post',
]);

const TO_BOTS = new Set<unknown>(['send', 'type', 'create', 'update', 'task']);

// action: the call's action, since only these of the bot tool hand text to a bot.
export function outbound(id: string, action?: unknown): boolean {
	return OUTBOUND.has(id) || (id === 'bot' && TO_BOTS.has(action)) || id.startsWith('mcp__') || id.startsWith('mdl__');
}
