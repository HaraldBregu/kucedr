import type { Tool } from '../types';

export function waitingPrompt(tools: readonly Tool[]): string {
	if (tools.length === 0) return '';
	return `## Tools to load\nYou have these tools too, but they are not in your tool list yet. When one fits the request, call \`tool_search\` with its name first; never say that you cannot do it: ${tools.map((tool) => `\`${tool.id}\``).join(', ')}.`;
}
