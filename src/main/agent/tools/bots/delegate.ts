import type { CoderInteraction, CoderInteractionResponse } from '../../../../shared/coding_types';
import { NETWORK_BOT_ID, type RemoteBot } from '../../../../shared/messaging';
import { botTools } from '../../../../shared/bot_tools';
import { botIds } from '../../../../shared/bot_ids';
import { workspaceBots } from '../../../bots/workspace';
import { currentWorkspace } from '../../../workspaces/current';
import { shownTasks } from './shown';

export interface BotJob {
	readonly session: string;
	readonly status: 'running' | 'waiting' | 'done' | 'failed' | 'stopped';
	readonly task: string;
	readonly startedAt: string;
	readonly finishedAt?: string;
	readonly reply?: string;
	readonly error?: string;
	// waiting: what the bot asked its caller.
	readonly question?: string;
	// What the bot's coding agent waits on from the caller while it works, oldest first: a permission or a question.
	readonly asks?: readonly string[];
}

export interface BotJobs {
	send(botId: string, text: string, session: string | undefined): BotJob;
	// A bot's jobs, newest first: each runs in a chat of its own.
	status(botId: string): BotJob[];
	// Stops the bot's open jobs, or only the one in the session.
	stop(botId: string, session: string | undefined): boolean;
	stopBot(botId: string): Promise<void>;
	// Other users' bots from the online registry, each addressed by its id.
	remote(): Promise<RemoteBot[]>;
	sendRemote(id: string, text: string, session: string | undefined): Promise<BotJob>;
	// The running bot asks whoever handed it the task; the answer comes as its next message.
	ask(question: string): void;
	// The running bot's coding agent asks whoever handed it the task, and waits for the answer. Only in a task a bot or a chat from
	// a channel handed over; none when the channel has no connection.
	permit?: (request: CoderInteraction) => Promise<CoderInteractionResponse> | undefined;
	// Answers the oldest thing a bot's coding agent waits on from this chat: allow for a permission, answers for its questions in their order.
	answer(botId: string, session: string | undefined, reply: { allow?: boolean; answers?: readonly string[] }): { answered: string; open: number };
}

// ponytail: the whole registry is read and filtered here; give the registry a search of its own when it outgrows one file.
const MAX_NETWORK = 50;

// Hands work to the user's bots and network bots. chain: the bots already running in this conversation, the caller last; "main" is the main chat.
export async function delegate(
	jobs: BotJobs,
	chain: readonly string[],
	input: { action: 'list' | 'show' | 'send' | 'answer' | 'status' | 'stop'; name?: string; query?: string; text?: string; session?: string; allow?: boolean; answers?: string[] }
): Promise<unknown> {
	const others = workspaceBots(currentWorkspace().id).filter((bot) => !chain.includes(bot.id));
	const states = (id: string) => jobs.status(id).map(({ session, status }) => ({ session, status }));
	if (input.action === 'list' || (input.action === 'status' && !input.name)) {
		const query = input.action === 'list' ? input.query?.toLowerCase() : undefined;
		const network = (await jobs.remote().catch(() => [])).filter(
			(bot) => !query || `${bot.name} ${bot.description}`.toLowerCase().includes(query)
		);
		if (input.action === 'list')
			return [
				...others.map((bot) => ({
					name: bot.name,
					...(bot.detail ? { detail: bot.detail } : {}),
					about: bot.description.slice(0, 300),
					// The coding agent that answers as the bot in place of a model.
					...(bot.harness ? { harness: bot.harness } : {}),
					// What the bot does by itself and what starts each.
					...(bot.tasks?.length ? { tasks: shownTasks(bot.tasks).map((task) => ({ ...task, text: task.text.slice(0, 300) })) } : {}),
					jobs: states(bot.id),
					...(bot.status ? { working: bot.status } : {}),
				})),
				...network.slice(0, MAX_NETWORK).map((bot) => ({ network: true, id: bot.id, name: bot.name, about: bot.description, jobs: states(bot.id) })),
			];
		return [
			...others.flatMap((bot) => {
				const mine = jobs.status(bot.id);
				return mine.length || bot.status ? [{ name: bot.name, jobs: mine, ...(bot.status ? { working: bot.status } : {}) }] : [];
			}),
			...network.flatMap((bot) => {
				const mine = jobs.status(bot.id);
				return mine.length ? [{ network: true, id: bot.id, name: bot.name, jobs: mine }] : [];
			}),
		];
	}
	if (!input.name) throw new Error(`bot ${input.action}: name is required.`);
	const name = input.name.toLowerCase();
	if (NETWORK_BOT_ID.test(name)) {
		if (input.action === 'show') {
			const found = (await jobs.remote().catch(() => [])).find((item) => item.id === name);
			if (!found) throw new Error(`bot show: no network bot has the id "${input.name}". Use action list.`);
			return { network: true, ...found, jobs: states(name) };
		}
		if (input.action === 'status') return { jobs: jobs.status(name) };
		if (input.action === 'stop') return { stopped: jobs.stop(name, input.session) };
		if (input.action === 'answer') throw new Error('bot answer: a network bot has no request to answer.');
		if (!input.text) throw new Error('bot send: text is required.');
		const { session, status } = await jobs.sendRemote(name, input.text, input.session);
		return { session, status };
	}
	const bot = others.find((item) => item.name.toLowerCase() === name);
	if (!bot) throw new Error(`bot ${input.action}: no other bot is named "${input.name}". Use action list.`);
	// The whole bot, in the fields update takes, so a change can start from what it has.
	if (input.action === 'show')
		return {
			name: bot.name,
			...(bot.detail ? { detail: bot.detail } : {}),
			description: bot.description,
			image: bot.avatar.image,
			...(bot.avatar.file ? { picture: bot.avatar.file } : {}),
			color: bot.avatar.from,
			shadow: bot.avatar.shadow,
			...(bot.harness ? { harness: bot.harness } : { model: bot.model, effort: bot.effort, skills: bot.skills, toolsOff: bot.toolsOff, tools: botTools(bot), toolsAsk: botIds(bot.toolsAsk), mcp: bot.mcp, online: bot.online }),
			...(bot.transcription ? { transcription: bot.transcription } : {}),
			...(bot.folder ? { folder: bot.folder } : {}),
			tasks: shownTasks(bot.tasks),
			jobs: states(bot.id),
			...(bot.status ? { working: bot.status } : {}),
		};
	if (input.action === 'status')
		return { jobs: jobs.status(bot.id), ...(bot.status ? { working: bot.status } : {}) };
	if (input.action === 'stop') return { stopped: jobs.stop(bot.id, input.session) };
	if (input.action === 'answer') {
		if (input.allow === undefined && !input.answers?.length) throw new Error('bot answer: allow or answers is required.');
		return jobs.answer(bot.id, input.session, { allow: input.allow, answers: input.answers });
	}
	if (!input.text) throw new Error('bot send: text is required.');
	const { session, status } = jobs.send(bot.id, input.text, input.session);
	return { session, status };
}
