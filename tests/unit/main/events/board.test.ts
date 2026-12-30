import { appendFileSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type * as Events from '../../../../src/main/events';
import type { forgetEvents as ForgetEvents } from '../../../../src/main/events/forget';
import type { readEvents as ReadEvents } from '../../../../src/main/events/read';

const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
let events: typeof Events;
let readEvents: typeof ReadEvents;
let forgetEvents: typeof ForgetEvents;
const file = (): string => path.join(folder, 'logs', 'events', 'events.jsonl');
const open = async (): Promise<void> => {
	jest.resetModules();
	events = await import('../../../../src/main/events');
	({ readEvents } = await import('../../../../src/main/events/read'));
	({ forgetEvents } = await import('../../../../src/main/events/forget'));
};

beforeEach(async () => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-events-')));
	process.env.KUCEDR_E2E_DATA_ROOT = folder;
	jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00.000Z') });
	await open();
});

afterEach(() => {
	jest.useRealTimers();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

it('shows what was still at work when the app closed as failed after the next start', async () => {
	events.emit('task.started', 'task/a', { workspaceId: 'default' });
	events.emit('task.started', 'task/b', { workspaceId: 'default' });
	events.emit('task.finished', 'task/b', { durationMs: 1 });
	appendFileSync(file(), 'half a line\n');
	appendFileSync(file(), `${JSON.stringify({ id: 'x', type: 'task.started', ts: '', source: 'task/c', schema: 2, payload: {} })}\n`);
	expect(events.board().get('task/a')?.state).toBe('running');
	await open();
	expect([...events.board().entries()].map(([source, entry]) => [source, entry.state])).toEqual([['task/a', 'failed'], ['task/b', 'done']]);
	if (process.platform !== 'win32') expect(statSync(file()).mode & 0o077).toBe(0);
});

it('keeps the log from growing without end and keeps the newest, in a new file put in its place', () => {
	events.emit('script.started', 'script/first', { workspaceId: 'default', chatId: 'chat' });
	const [first] = readFileSync(file(), 'utf8').split('\n');
	appendFileSync(file(), `${Array.from({ length: 6_000 }, (_, index) => first.replace('script/first', `script/${index}`)).join('\n')}\n`);
	const before = statSync(file(), { bigint: true }).ino;
	events.emit('script.started', 'script/last', { workspaceId: 'default', chatId: 'chat' });
	expect(statSync(file(), { bigint: true }).ino).not.toBe(before);
	const kept = readEvents().map((event) => event.source);
	expect(kept).toHaveLength(2_001);
	expect(kept[0]).toBe('script/4000');
	expect(kept.at(-1)).toBe('script/last');
});

it.each(['chat', 'shop'])('forgets what it keeps of %s, but what still runs only once it ended', async (id) => {
	const bot = (session: string, workspaceId: string): void => events.emit('bot.finished', 'bot/ada', { bot: 'ada', session, workspaceId, chain: [], durationMs: 1, report: `Reply in ${session}.` });
	for (const [name, chatId, workspaceId] of [['theirs', 'chat', 'shop'], ['open', 'chat', 'shop'], ['ours', 'other', 'default']]) {
		events.emit('script.started', `script/${name}`, { workspaceId, chatId });
		events.emit('task.started', `task/${name}`, { workspaceId, originChatId: chatId });
		bot(chatId, workspaceId);
	}
	for (const name of ['theirs', 'ours']) {
		events.emit('script.exited', `script/${name}`, { durationMs: 1, exitCode: 0 });
		events.emit('task.finished', `task/${name}`, { durationMs: 1 });
	}
	appendFileSync(file(), 'half a line\n');
	forgetEvents(id);
	expect(readFileSync(file(), 'utf8')).not.toMatch(/"chat"|"shop"|Reply in chat/);
	expect(readFileSync(file(), 'utf8')).toContain('half a line\n');
	const names = (): string[] => [...events.board().values()].map((entry) => `${entry.kind} ${entry.kind === 'bot' ? entry.chatId : entry.id}`).sort();
	expect(names()).toEqual(['bot other', 'script open', 'script ours', 'task open', 'task ours']);
	await open();
	expect(names()).toEqual(['bot other', 'script ours', 'task ours']);
});

it('keeps the reply of a task out of the log and hands it on', () => {
	const listener = jest.fn();
	events.eventListeners.add(listener);
	events.emit('task.finished', 'task/a', { workspaceId: 'default', durationMs: 1, report: 'The case is about Rossi.' });
	expect(listener).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ report: 'The case is about Rossi.' }) }));
	expect(readEvents()).toHaveLength(1);
	expect(readFileSync(file(), 'utf8')).not.toContain('Rossi');
});

it('hears of an event wherever it listens', () => {
	const listener = jest.fn();
	events.eventListeners.add(listener);
	events.emit('task.progress', 'task/a', { step: 2 });
	expect(listener).toHaveBeenCalledWith(expect.objectContaining({ type: 'task.progress', source: 'task/a', payload: { step: 2 } }));
	expect(readEvents()).toHaveLength(1);
});

describe('what a chat is told of background work', () => {
	const script = (id: string, chatId: string, workspaceId = 'default'): void => events.emit('script.started', `script/${id}`, { workspaceId, chatId });
	const task = (id: string, workspaceId = 'default'): void => events.emit('task.started', `task/${id}`, { workspaceId });

	it('says nothing when there is none', () => {
		expect(events.digest('chat', 'default')).toBe('');
	});

	it('names its own commands and the tasks of its workspace, and only counts the commands of other chats', () => {
		script('mine', 'chat');
		script('other', 'other');
		script('over', 'other');
		events.emit('script.exited', 'script/over', { durationMs: 1, exitCode: 0 });
		task('daily');
		task('away', 'shop');
		jest.advanceTimersByTime(5_000);
		events.emit('script.exited', 'script/mine', { durationMs: 5_000, exitCode: 3 });
		const text = events.digest('chat', 'default');
		expect(text).toContain('- process session mine: exited with code 3 at 2026-12-30T10:00:05.000Z after 5s');
		expect(text).toContain('- task daily: running since 2026-12-30T10:00:00.000Z');
		expect(text).toContain('- background commands running in other chats: 1');
		for (const hidden of ['away', 'other:', 'over']) expect(text).not.toContain(hidden);
	});

	it('leaves out tasks that ended more than a day ago and shows at most six lines, what runs first', () => {
		task('old');
		events.emit('task.failed', 'task/old', { durationMs: 1 });
		jest.setSystemTime(new Date('2026-12-31T10:00:01.000Z'));
		task('new');
		events.emit('task.failed', 'task/new', { durationMs: 1 });
		const text = events.digest('chat', 'default');
		expect(text).toContain('- task new: failed');
		expect(text).not.toContain('old');
		for (let index = 0; index < 8; index += 1) script(`run${index}`, 'chat');
		const lines = events.digest('chat', 'default').split('\n').filter((line) => line.startsWith('- '));
		expect(lines).toHaveLength(6);
		expect(lines.every((line) => line.includes('running'))).toBe(true);
	});

	it('says that work was interrupted when the app closed during it', async () => {
		script('mine', 'chat');
		await open();
		expect(events.digest('chat', 'default')).toContain('- process session mine: interrupted when the application closed');
	});
});
