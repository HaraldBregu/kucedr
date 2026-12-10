import type { Tool } from '../types';

export function requiresExplicitRequest(tool: Tool): boolean {
	return [
		'fetch_web_page',
		'use_web_browser',
		'use_computer',
		'create_image',
		'create_video',
		'create_sound',
		'record',
		'memory',
		'task',
	].includes(tool.id);
}
