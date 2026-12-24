import type Store from 'electron-store';
import type { Bot, BotStatus } from '../../shared/bot';
import { openStore } from '../shared/open_store';
import { settingsLocation } from '../shared/settings_location';
import { typed } from '../shared/typed';

// One of a bot's own tasks at work in a chat, with what set it off.
export interface TaskRun {
	readonly bot: string;
	readonly task: string;
	readonly session: string;
	readonly workspaceId: string;
	readonly trigger: NonNullable<Bot['runs']>[number]['trigger'];
	readonly startedAt: number;
}

// What a bot has open in a chat, kept so that it goes on after the app closed. status: its mark while it works; job: the task
// another chat handed to it and who waits for it; own: its own task; text: the message it starts with, until its chat has it;
// chain: the bots whose runs led to it; tries: how often in a row it was started again after a crash; turn, needs and used: when the
// turn began that its terminal is at, what that waits for the user with, and whether the user wrote something of their own there;
// paused: the user paused it, so it does not go on before they say so. job,
// text, needs and the task in status are sealed like the chats.
export interface OpenWork {
	readonly bot: string;
	readonly session: string;
	readonly status?: BotStatus;
	readonly job?: string;
	readonly own?: TaskRun;
	readonly text?: string;
	readonly chain?: readonly string[];
	readonly tries?: { readonly count: number; readonly at: number };
	readonly turn?: number;
	readonly needs?: string;
	readonly used?: boolean;
	readonly paused?: true;
}

interface BotData {
	bots: Bot[];
	left: OpenWork[];
}

let store: Store<BotData> | undefined;

// ponytail: every bot in one file; split per bot if bots grow large.
export function botStore(): Store<BotData> {
	if (store) return store;
	const defaults: BotData = { bots: [], left: [] };
	const { serialize, deserialize } = typed<BotData>(defaults);
	store = openStore<BotData>({
		name: 'bots',
		cwd: settingsLocation(),
		defaults,
		serialize,
		deserialize: (text) => {
			const data = deserialize(text);
			return { ...data, bots: (data.bots ?? []).filter((bot) => typeof bot === 'object' && bot !== null) };
		},
	});
	// Bots saved before what they do was kept as description kept it as prompt; the prompt wins over a short description saved beside it.
	const bots = store.get('bots') as (Bot & { prompt?: string })[];
	if (bots.some((bot) => 'prompt' in bot))
		store.set(
			'bots',
			bots.map(({ prompt, ...bot }) => ({ ...bot, description: prompt ?? bot.description ?? '' }))
		);
	return store;
}
