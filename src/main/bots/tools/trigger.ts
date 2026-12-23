import { z } from 'zod';
import { BOT_COMMAND_MAX, BOT_FOLDER_MAX } from '../../../shared/bot';

// What starts a bot's background task, as the bot tools take it.
export const triggerSchema = z.discriminatedUnion('kind', [
	z.strictObject({ kind: z.literal('schedule'), cron: z.string().describe('Five-field cron, such as 0 9 * * 1-5 for weekdays at 09:00; at most once every 5 minutes.') }),
	z.strictObject({ kind: z.literal('files'), folder: z.string().max(BOT_FOLDER_MAX).describe('A folder in the one the bot works in (its own folder, else the workspace files), relative to it, empty for all of it; the task starts when a file in it changes.') }),
	z.strictObject({ kind: z.literal('start') }).describe('The task starts when the app starts.'),
	z
		.strictObject({ kind: z.literal('webhook') })
		.describe("The task starts when a request reaches the app's address on this computer, and gets the request's body as untrusted data. The user copies the ready command from the task in the bot's settings; you cannot read the address or its secret."),
	z
		.strictObject({
			kind: z.literal('event'),
			bot: z.string().max(100).optional().describe('The name of the bot to wait for; any bot of the workspace when left out.'),
			outcome: z
				.enum(['done', 'failed', 'command'])
				.optional()
				.describe('Only when that work finished (done) or failed; either when left out. command: not when its work ends, but each time a command ends that its coding agent ran in its terminal, for a bot that runs in a terminal.'),
			command: z.string().max(BOT_COMMAND_MAX).optional().describe('With outcome command: only commands that hold this text, such as npm test. An agent runs many commands, so give it unless every one matters.'),
		})
		.describe("The task starts each time another bot of the workspace ends a piece of work: a reply in a chat with the user, a task handed to it or one of its own background tasks. It gets that bot's last reply, or for a command the command, its exit code and the end of its output. A bot is never started by work it led to itself."),
	z.strictObject({
		kind: z.literal('device'),
		on: z
			.enum(['wake', 'unlock', 'online', 'battery'])
			.describe('wake: the computer wakes from sleep; unlock: the screen is unlocked; online: the network comes back; battery: the computer switches to battery power. unlock and battery are not reported on Linux.'),
	}),
]);
