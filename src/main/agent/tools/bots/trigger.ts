import { z } from 'zod';

// What starts a bot's background task, as the bot tools take it.
export const triggerSchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('schedule'), cron: z.string().describe('Five-field cron, such as 0 9 * * 1-5 for weekdays at 09:00; at most once every 5 minutes.') }),
	z.object({ kind: z.literal('files'), folder: z.string().max(500).describe('A folder in the workspace files, relative to them; the task starts when a file in it changes.') }),
	z.object({ kind: z.literal('start') }).describe('The task starts when the app starts.'),
]);
