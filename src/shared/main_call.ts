import { BOT_SPLITS } from './bot_splits';

// A bot's call as the main agent tool it is a function of would have been made, for code that tells tools apart by name and action.
export function mainCall(name: string, input: unknown): { name: string; input: Record<string, unknown> } {
	const own = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const split = BOT_SPLITS.find((entry) => entry.id === name);
	return split ? { name: split.of, input: { ...own, ...split.fixed } } : { name, input: own };
}
