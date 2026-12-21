import { APP_SPLITS } from './splits/app';
import { BOTS_SPLITS } from './splits/bots';
import { BROWSER_SPLITS } from './splits/browser';
import { COMPUTER_SPLITS } from './splits/computer';
import { CORE_SPLITS } from './splits/core';

// One function of a main agent tool, given to bots as a tool of its own.
export interface BotSplit {
	readonly id: string;
	// The main agent tool it is a function of.
	readonly of: string;
	// What the call sends that tool on top of its own input, such as { action: 'open' }.
	readonly fixed: Readonly<Record<string, unknown>>;
	// The parent's input fields it takes, and those it needs.
	readonly fields: readonly string[];
	readonly required: readonly string[];
	readonly label: string;
	// For the user, in the bot editor.
	readonly editor: string;
	// For the model.
	readonly description: string;
}

export const BOT_SPLITS: readonly BotSplit[] = [...CORE_SPLITS, ...BROWSER_SPLITS, ...COMPUTER_SPLITS, ...BOTS_SPLITS, ...APP_SPLITS];
