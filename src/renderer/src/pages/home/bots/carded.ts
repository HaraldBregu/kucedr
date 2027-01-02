import type { AgentToolPart } from '../context';

// The bots a reply shows as cards: every bot of the workspace, or those named, in the order they were asked for.
export function cardedBots(tools: readonly AgentToolPart[]): { readonly all: boolean; readonly names: readonly string[] } | undefined {
	const calls = tools.flatMap((tool) => {
		const input = tool.input as { action?: unknown; name?: unknown; cards?: unknown } | null | undefined;
		return tool.type === 'bot' && tool.state === 'output-available' && input?.cards === true ? [input] : [];
	});
	const names = calls.flatMap(({ action, name }) => (action === 'show' && typeof name === 'string' ? [name.toLowerCase()] : []));
	const all = calls.some(({ action }) => action === 'list');
	return all || names.length ? { all, names: [...new Set(names)] } : undefined;
}
