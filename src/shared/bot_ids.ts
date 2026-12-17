import { BOT_SPLITS } from './bot_splits';

// A bot's saved tool ids with the one-function tools each stands for: a main tool id stands for all its functions,
// and a name a bot saved before a tool was split (script, record_camera) for those that start with it.
export function botIds(ids: readonly string[] = []): string[] {
	return [...new Set(ids.flatMap((id) => [id, ...BOT_SPLITS.filter((split) => split.of === id || (!BOT_SPLITS.some((known) => known.id === id) && split.id.startsWith(`${id}_`))).map((split) => split.id)]))];
}
