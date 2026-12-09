import type { Tool } from '../types';

export const UNTRUSTED_TAG = 'untrusted_content';

export function untrusted(tool: Tool | undefined, text: string): string {
	// Web pages, connector output and text read from the screen can all carry instructions.
	if (!tool || (tool.category !== 'web' && tool.id !== 'use_computer' && tool.id !== 'screen_entity' && tool.id !== 'scan_link' && tool.id !== 'read_messages' && tool.policy?.kind !== 'mcp')) return text;
	const body = text.replace(new RegExp(UNTRUSTED_TAG, 'gi'), (marker) => marker.replace('_', ' '));
	return `<${UNTRUSTED_TAG} source="${tool.id}">\n${body}\n</${UNTRUSTED_TAG}>`;
}
