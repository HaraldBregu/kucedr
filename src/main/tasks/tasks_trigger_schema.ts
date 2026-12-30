import { z } from 'zod';
import { BOT_COMMAND_MAX, BOT_FOLDER_MAX, BOT_URL_MAX } from '../../shared/bot';

// What starts a background task, as the bot tools and the task tool take it.
export const triggerSchema = z.discriminatedUnion('kind', [
	z.strictObject({ kind: z.literal('schedule'), cron: z.string().describe('Five-field cron, such as 0 9 * * 1-5 for weekdays at 09:00; at most once every 5 minutes.') }),
	z.strictObject({ kind: z.literal('files'), folder: z.string().max(BOT_FOLDER_MAX).describe('A folder in the one the bot works in (its own folder, else the workspace files), relative to it, empty for all of it; the task starts when a file in it changes.') }),
	z.strictObject({ kind: z.literal('start') }).describe('The task starts when the app starts.'),
	z
		.strictObject({ kind: z.literal('webhook') })
		.describe("The task starts when a request reaches the app's address on this computer, and gets the request's body as untrusted data. The user copies the ready command from the task in the bot's settings; you cannot read the address or its secret."),
	z
		.strictObject({
			kind: z.literal('page'),
			url: z.string().url().max(BOT_URL_MAX).describe('The public HTTP(S) address to watch: a page, an RSS or Atom feed, or a JSON address.'),
			minutes: z.number().int().min(5).max(1440).describe('How often it is read, in minutes: 5 to 1440.'),
		})
		.describe('The task starts when the text at a web address changed since it was last read, and gets the lines that were added and removed as untrusted data. The first read only keeps a copy. It is read the way fetch_web_page reads, so a page built by JavaScript or behind a sign-in never shows a change. In a workspace that connects through Tor, a proxy or a VPN it is not read at all.'),
	z
		.strictObject({
			kind: z.literal('event'),
			bot: z.string().max(100).optional().describe('The name of the bot to wait for; any bot of the workspace when left out.'),
			outcome: z
				.enum(['done', 'failed', 'command'])
				.optional()
				.describe('Only when that work finished (done) or failed; either when left out. command: not when its work ends, but each time a command ends that a coding agent ran in one of its terminals.'),
			command: z.string().max(BOT_COMMAND_MAX).optional().describe('With outcome command: only commands that hold this text, such as npm test. An agent runs many commands, so give it unless every one matters.'),
		})
		.describe("The task starts each time another bot of the workspace ends a piece of work: a reply in a chat with the user, a task handed to it or one of its own background tasks. It gets that bot's last reply, or for a command the command, its exit code and the end of its output. A bot is never started by work it led to itself."),
	z
		.strictObject({
			kind: z.literal('task'),
			task: z
				.string()
				.min(1)
				.max(100)
				.describe("The background task to wait for, by its id: another one of this bot's, or one of another bot of the workspace. Another task of the same bot can be given by its place among the bot's tasks instead, counted from 1, which is how a task made in the same call is named, since it has no id yet."),
			on: z.enum(['start', 'end']).describe('start: each time a run of that task begins; end: each time one finishes or fails.'),
		})
		.describe("The task starts each time that one background task begins a run or ends one, however that run was started. It is told which task and, at an end, gets that run's last reply. A task is never started by a run it led to itself."),
	z.strictObject({
		kind: z.literal('device'),
		on: z
			.enum(['wake', 'unlock', 'online', 'battery'])
			.describe('wake: the computer wakes from sleep; unlock: the screen is unlocked; online: the network comes back; battery: the computer switches to battery power. unlock and battery are not reported on Linux.'),
	}),
]);
