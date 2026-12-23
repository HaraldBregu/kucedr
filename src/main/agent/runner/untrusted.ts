import type { Tool } from '../types';
import { mainCall } from '../../../shared/main_call';

export const UNTRUSTED_TAG = 'untrusted_content';

const BOT_ACTIONS = new Set(['list', 'show', 'read', 'task', 'send', 'answer', 'status', 'type', 'stop']);

export function untrusted(tool: Tool | undefined, text: string, action?: unknown): string {
	// Web pages, connector output, bot replies and text read from the screen can all carry instructions.
	const id = tool && mainCall(tool.id, {}).name;
	const bot = id === 'bot' && BOT_ACTIONS.has(String(action));
	if (!tool || (tool.category !== 'web' && id !== 'use_computer' && !bot && tool.policy?.kind !== 'mcp')) return text;
	const body = text.replace(new RegExp(UNTRUSTED_TAG, 'gi'), (marker) => marker.replace('_', ' '));
	return `<${UNTRUSTED_TAG} source="${tool.id}">\n${body}\n</${UNTRUSTED_TAG}>`;
}
