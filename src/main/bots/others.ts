import type { CodingSessions } from '../coding/background';
import { sessionBot } from './session';

const STATE = {
	running: 'working now',
	waiting: 'working now, waiting for an approval',
	queued: 'waiting for its turn',
	idle: 'between turns',
	cancelled: 'stopped',
	failed: 'failed',
};

// What the other chats of the same bot on a coding agent are doing, told to the chat about to take a turn so the chats do not
// undo each other's work. The chats write in the one folder at the same time.
// ponytail: the five chats active in the last day, as they stand when the turn starts.
export function botOthers(coding: Pick<CodingSessions, 'activity'>, sessionsPath: string, sessionId: string): string {
	const bot = sessionBot(sessionsPath, sessionId)?.id;
	const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
	const others = coding
		.activity()
		.sessions.filter(
			(entry) =>
				entry.id !== sessionId &&
				(entry.lastEventAt ?? entry.startedAt) > since &&
				sessionBot(sessionsPath, entry.id)?.id === bot
		)
		.sort((left, right) => (right.lastEventAt ?? right.startedAt).localeCompare(left.lastEventAt ?? left.startedAt))
		.slice(0, 5);
	if (!bot || others.length === 0) return '';
	return [
		'## Your other sessions',
		'You are also at work in other sessions in this folder, each with its own task, and those at work now write here at the same time as you, so read a file again right before you change it. Keep to your own task: leave theirs and the files they changed to them, and do not undo their changes. When your task needs one of their files, change only what it needs.',
		...others.map(
			(entry) =>
				`- ${STATE[entry.status]}: "${entry.task.trim().replace(/\s+/gu, ' ').slice(0, 200)}"${entry.lastEvent ? ` Last step: ${entry.lastEvent.replace(/\s+/gu, ' ').slice(0, 150)}.` : ''}${entry.changedFiles.length ? ` Changed files: ${entry.changedFiles.slice(0, 10).join(', ')}.` : ''}`
		),
	].join('\n');
}
