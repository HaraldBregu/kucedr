import type { Tool } from '../types';

export const UNTRUSTED_TAG = 'untrusted_content';

const BOT_ACTIONS = new Set(['list', 'send', 'status', 'stop']);

export function untrusted(tool: Tool | undefined, text: string, action?: unknown): string {
	// Web pages, connector output, bot replies and text read from the screen can all carry instructions.
	const bot = tool?.id === 'application' && BOT_ACTIONS.has(String(action));
	if (!tool || (tool.category !== 'web' && tool.id !== 'use_computer' && !bot && tool.policy?.kind !== 'mcp')) return text;
	const body = text.replace(new RegExp(UNTRUSTED_TAG, 'gi'), (marker) => marker.replace('_', ' '));
	return `<${UNTRUSTED_TAG} source="${tool.id}">\n${body}\n</${UNTRUSTED_TAG}>`;
}
