import type { Bot, BotStatus } from '../../../shared/bot';
import type { ChatHarness, CoderInteraction, CoderInteractionResponse } from '../../../shared/coding_types';
import { NETWORK_BOT_ID, type RemoteBot } from '../../../shared/messaging';
import type { TerminalProgram } from '../../../shared/terminal';
import { botSkills } from '../../../shared/bot_skills';
import { botTools } from '../../../shared/bot_tools';
import { botIds } from '../../../shared/bot_ids';
import { workspaceBots } from '../workspace';
import { currentWorkspace } from '../../workspaces/current';
import { mainOnly } from './main';
import { retask, type TaskChange } from './retask';
import { shownTasks } from './shown';

// One of the things a bot works on at the moment. needs: what it waits on the user for; harness: the coding agent that answers
// there in place of the bot's model; program: the coding agent whose terminal it is.
export type BotWork = Omit<BotStatus, 'count'> & { readonly needs?: string; readonly harness?: string; readonly program?: TerminalProgram };

// What a send starts a new chat of a bot on in place of the bot's model: a coding agent, or with terminal its own program.
export type BotStart = ChatHarness & { readonly terminal?: boolean };

export interface BotJob {
	readonly session: string;
	readonly status: 'running' | 'waiting' | 'done' | 'failed' | 'stopped';
	readonly task: string;
	readonly startedAt: string;
	readonly finishedAt?: string;
	readonly reply?: string;
	readonly incomplete?: true;
	readonly error?: string;
	// waiting: what the bot asked its caller.
	readonly question?: string;
	// What the bot's coding agent waits on from the caller while it works, oldest first: a permission or a question.
	readonly asks?: readonly string[];
}

export interface BotJobs {
	// harness: what a new chat runs on in place of the bot's model.
	send(botId: string, text: string, session: string | undefined, harness?: BotStart): BotJob;
	// The running bot opens a terminal on a coding agent's program as itself, or goes on in one it opened, and stops the work of one.
	open(program: TerminalProgram | undefined, text: string, session: string | undefined): BotJob;
	close(session: string): boolean;
	// A bot's jobs, newest first: each runs in a chat of its own.
	status(botId: string): BotJob[];
	// What the bot works on now, whoever started it, oldest first.
	working(botId: string): readonly BotWork[];
	// Stops the bot's open jobs, or only the one in the session; for the main agent, all the bot works on.
	stop(botId: string, session: string | undefined): boolean;
	stopBot(botId: string): Promise<void>;
	// Stops the run of a background task at work, once it was switched off.
	stopTask(taskId: string): void;
	dropShells(botId: string): Promise<void>;
	// For the main agent only. Starts one of the bot's background tasks now, and gives its session; the chat that asked is told how
	// it ended.
	run(botId: string, taskId: string): string;
	// The bot's chats, runs and memory, or the end of one chat with what its terminal shows.
	read(bot: Bot, session: string | undefined): Promise<unknown>;
	// Types a text and then keys into the terminal of a chat of the bot, and gives what it shows after.
	type(botId: string, session: string, text: string | undefined, keys: readonly string[]): Promise<string | undefined>;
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
	input: {
		action: 'list' | 'show' | 'read' | 'task' | 'run' | 'send' | 'answer' | 'status' | 'type' | 'stop';
		name?: string;
		query?: string;
		text?: string;
		session?: string;
		allow?: boolean;
		answers?: string[];
		task?: TaskChange;
		keys?: string[];
		harness?: BotStart;
	}
): Promise<unknown> {
	if (['read', 'task', 'run', 'type'].includes(input.action)) mainOnly(input.action);
	const others = workspaceBots(currentWorkspace().id).filter((bot) => !chain.includes(bot.id));
	const states = (id: string) => jobs.status(id).map(({ session, status }) => ({ session, status }));
	const work = ({ id }: Bot) => {
		const working = jobs.working(id);
		return working.length ? { working } : {};
	};
	if (input.action === 'list' || (input.action === 'status' && !input.name)) {
		const query = input.action === 'list' ? input.query?.toLowerCase() : undefined;
		const network = (await jobs.remote().catch(() => [])).filter(
			(bot) => !query || `${bot.name} ${bot.description}`.toLowerCase().includes(query)
		);
		if (input.action === 'list')
			return [
				...others.map((bot) => ({
					name: bot.name,
					...(bot.disabled ? { disabled: true } : {}),
					...(bot.detail ? { detail: bot.detail } : {}),
					about: bot.description.slice(0, 300),
					// What the bot does by itself and what starts each.
					...(bot.tasks?.length ? { tasks: shownTasks(bot.tasks).map((task) => ({ ...task, text: task.text.slice(0, 300) })) } : {}),
					jobs: states(bot.id),
					...work(bot),
				})),
				...network.slice(0, MAX_NETWORK).map((bot) => ({ network: true, id: bot.id, name: bot.name, about: bot.description, jobs: states(bot.id) })),
			];
		return [
			...others.flatMap((bot) => {
				const mine = jobs.status(bot.id);
				const now = work(bot);
				return mine.length || now.working ? [{ name: bot.name, jobs: mine, ...now }] : [];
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
			if (!found) throw new Error(`bot show: no network bot has the id "${input.name}". List the bots to see which there are.`);
			return { network: true, ...found, jobs: states(name) };
		}
		if (input.action === 'status') return { jobs: jobs.status(name) };
		if (input.action === 'stop') return { stopped: jobs.stop(name, input.session) };
		if (input.action !== 'send') throw new Error(`bot ${input.action}: a network bot belongs to someone else and only takes tasks.`);
		if (!input.text) throw new Error('bot send: text is required.');
		if (input.harness) throw new Error('bot send: a network bot runs as its owner set it up; leave harness out.');
		const { session, status } = await jobs.sendRemote(name, input.text, input.session);
		return { session, status };
	}
	const bot = others.find((item) => item.name.toLowerCase() === name);
	if (!bot) throw new Error(`bot ${input.action}: no other bot is named "${input.name}". List the bots to see their names.`);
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
			model: bot.model,
			effort: bot.effort,
			skills: botSkills(bot),
			tools: botTools(bot),
			toolsAsk: botIds(bot.toolsAsk),
			mcp: bot.mcp,
			online: bot.online,
			...(bot.disabled ? { disabled: true } : {}),
			...(bot.transcription ? { transcription: bot.transcription } : {}),
			...(bot.folder ? { folder: bot.folder } : {}),
			tasks: shownTasks(bot.tasks),
			jobs: states(bot.id),
			...work(bot),
		};
	if (input.action === 'status') return { jobs: jobs.status(bot.id), ...work(bot) };
	if (input.action === 'read') return jobs.read(bot, input.session);
	if (input.action === 'task') {
		const tasks = retask(bot.id, input.task ?? {}).tasks;
		if (input.task?.disabled && input.task.id) jobs.stopTask(input.task.id);
		return { tasks: shownTasks(tasks) };
	}
	if (input.action === 'run') {
		if (!input.task?.id) throw new Error('bot run: task with the id of the background task is required.');
		return { session: jobs.run(bot.id, input.task.id) };
	}
	if (input.action === 'type') {
		if (!input.session || (!input.text && !input.keys?.length)) throw new Error('bot type: session and text or keys are required.');
		return { screen: await jobs.type(bot.id, input.session, input.text, input.keys ?? []) };
	}
	if (input.action === 'stop') return { stopped: jobs.stop(bot.id, input.session) };
	if (input.action === 'answer') {
		if (input.allow === undefined && !input.answers?.length) throw new Error('bot answer: allow or answers is required.');
		return jobs.answer(bot.id, input.session, { allow: input.allow, answers: input.answers });
	}
	if (!input.text) throw new Error('bot send: text is required.');
	const { session, status } = jobs.send(bot.id, input.text, input.session, input.harness);
	return { session, status };
}
