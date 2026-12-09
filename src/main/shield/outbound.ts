const OUTBOUND = new Set([
	'search_web',
	'fetch_web_page',
	'use_web_browser',
	'create_image',
	'create_sound',
	'create_video',
	'bash',
	'process',
	'use_computer',
	'screen_entity',
	'scan_link',
	'send_message',
	'agent',
]);

export function outbound(id: string): boolean {
	return OUTBOUND.has(id) || id.startsWith('mcp__') || id.startsWith('mdl__');
}
