import type { Tool } from '../../agent/types';
import { BOT_SPLITS } from '../../../shared/bot_splits';
import { splitTool } from './split';

// A bot's tools: each main agent tool with several functions becomes one tool per function, from the tool built for this run.
export function botToolset(tools: readonly Tool[]): Tool[] {
	return tools.flatMap((tool) => {
		const splits = BOT_SPLITS.filter((split) => split.of === tool.id);
		return splits.length ? splits.map((split) => splitTool(tool, split)) : [tool];
	});
}
