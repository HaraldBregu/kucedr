import { botLoops } from './loops';

// What a bot's other sessions are working on at this moment, told to a session at the start of its run so the sessions of one bot
// do not redo or undo each other's work. What its sessions finished is in the bot's memory, one line per session (bots/log.ts).
// ponytail: as they stand when the run starts; a session that starts later is not told to a run already going.
export function botNow(botId: string, sessionId: string): string {
	const others = (botLoops.get(botId) ?? []).filter((loop) => loop.session !== sessionId);
	if (others.length === 0) return '';
	return [
		'## Your other sessions',
		'You are at work in other sessions at this moment, each with its own task. You all share one memory and the same files, and none of you sees the others\' chats. Keep to your own task: do not redo or undo theirs, and when your work touches a file one of them may be changing, read it again right before you change it. What a session of yours finished is in your memory.',
		...others.map(
			(loop) =>
				`- since ${loop.since}, ${loop.kind === 'task' ? 'on a task handed to you or one of your own background tasks' : 'in a chat with the user'}: "${loop.task.trim().replace(/\s+/gu, ' ').slice(0, 200)}"`
		),
	].join('\n');
}
