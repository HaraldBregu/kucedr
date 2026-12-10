import type { Tool } from '../types';

export function requiresExplicitRequest(tool: Tool): boolean {
	return [
		'fetch_web_page',
		'use_web_browser',
		'use_computer',
		'media',
		'memory',
		'task',
	].includes(tool.id);
}
