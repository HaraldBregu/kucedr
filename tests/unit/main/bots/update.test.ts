import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Bot, BotInput, BotTask } from '../../../../src/shared/bot';
import { mergeBot } from '../../../../src/main/bots/merge';
import { botPages } from '../../../../src/main/bots/pages';
import { botStore } from '../../../../src/main/bots/store';
import { updateBot } from '../../../../src/main/bots/update';

const SINCE = '2026-01-01T09:00:00.000Z';
const AVATAR = { from: '#112233', to: '#445566', angle: 90, shadow: 'none' as const };
const DAILY: BotTask = { id: 'daily', text: 'Look at the issues', trigger: { kind: 'schedule', cron: '0 9 * * *', since: SINCE } };
const input = (more: Partial<BotInput> = {}): BotInput => ({ name: 'Engel', description: '', avatar: AVATAR, tools: [], ...more });
const bot = (more: Partial<Bot> = {}): Bot => ({ ...input(), id: 'one', createdAt: SINCE, ...more }) as Bot;
const save = (...bots: Bot[]): void => botStore().set('bots', bots);
const since = (saved: Bot): number => Date.parse((saved.tasks?.[0].trigger as { since: string }).since);

it('keeps what the app wrote: its runs, what it is at, its workspace and its age', () => {
	const own = { runs: [{ at: SINCE, session: 's', trigger: 'manual' as const, durationMs: 1 }], status: { session: 's', kind: 'chat' as const, task: 'x', since: SINCE } };
	save(bot(own));
	expect(updateBot('one', input({ name: 'Ada' }))).toMatchObject({ ...own, name: 'Ada', id: 'one', createdAt: SINCE });
	expect(() => updateBot('gone', input())).toThrow('Bot not found.');
});

it('keeps a task paused that the user paused, until it no longer starts by itself', () => {
	save(bot({ tasks: [{ ...DAILY, paused: true }] }));
	expect(updateBot('one', input({ tasks: [{ ...DAILY, text: 'Look again' }] })).tasks).toEqual([{ ...DAILY, text: 'Look again', paused: true }]);
	expect(updateBot('one', input({ tasks: [{ id: 'daily', text: 'Look again' }] })).tasks).toEqual([{ id: 'daily', text: 'Look again' }]);
});

it('counts its schedules anew when it is switched on again', () => {
	save(bot({ tasks: [DAILY], disabled: true }));
	expect(since(updateBot('one', input({ tasks: [DAILY], disabled: true })))).toBe(Date.parse(SINCE));
	const before = Date.now();
	expect(since(updateBot('one', input({ tasks: [DAILY] })))).toBeGreaterThanOrEqual(before);
});

it('can still be changed and switched off when its folder is gone, but takes no other folder that is not there', () => {
	const gone = path.join(botPages({ id: 'one' }), 'gone');
	const tasks: BotTask[] = [{ id: 'watch', text: 'Read what is new', trigger: { kind: 'files', folder: 'inbox' } }];
	save(bot({ folder: gone, tasks }));
	expect(updateBot('one', input({ name: 'Ada', disabled: true, folder: gone, tasks }))).toMatchObject({ name: 'Ada', disabled: true, folder: gone, tasks });
	expect(() => updateBot('one', input({ folder: `${gone}-too` }))).toThrow("A bot's folder must be the absolute path of an existing folder.");
	expect(updateBot('one', input())).not.toHaveProperty('folder');
	expect(() => updateBot('one', input({ folder: gone }))).toThrow("A bot's folder must be the absolute path of an existing folder.");
});

it('is refused when the bot would wait for itself or take the name of another', () => {
	const bots = [bot(), bot({ id: 'two', name: 'Ada' }), bot({ id: 'away', name: 'Eve', workspace: 'other' })];
	save(...bots);
	expect(() => updateBot('one', input({ tasks: [{ text: 'x', trigger: { kind: 'event', bot: 'one' } }] }))).toThrow('A bot cannot wait for itself');
	expect(() => updateBot('one', input({ name: 'ada ' }))).toThrow('A bot named "ada" already exists in this workspace.');
	expect(botStore().get('bots')).toEqual(bots);
	expect(updateBot('one', input({ name: 'Eve' })).name).toBe('Eve');
});

it('takes the start from a task of another bot that waited for one that is gone', () => {
	save(bot({ tasks: [{ id: 'first', text: 'First' }] }), bot({ id: 'two', name: 'Ada', tasks: [{ id: 'next', text: 'Next', trigger: { kind: 'task', task: 'first', on: 'end' } }] }));
	updateBot('one', input());
	expect(botStore().get('bots')[1].tasks).toEqual([{ id: 'next', text: 'Next' }]);
});

it('drops the copy of a watched page with the task or its trigger, and keeps it otherwise', () => {
	const watch = (id: string): BotTask => ({ id, text: 'Compare it', trigger: { kind: 'page', url: 'https://example.com/', minutes: 5 } });
	const copy = (id: string): string => path.join(botPages({ id: 'one' }), `${id}.json`);
	save(bot({ tasks: [watch('kept'), watch('by-hand'), watch('gone')] }));
	mkdirSync(botPages({ id: 'one' }), { recursive: true });
	for (const id of ['kept', 'by-hand', 'gone']) writeFileSync(copy(id), '{}');
	updateBot('one', input({ tasks: [{ ...watch('kept'), text: 'Compare it well' }, { id: 'by-hand', text: 'Compare it' }] }));
	expect(['kept', 'by-hand', 'gone'].map((id) => existsSync(copy(id)))).toEqual([true, false, false]);
});

it('merges only the changed fields and tasks into what is saved', () => {
	const saved = bot({ description: 'Saved.', tasks: [DAILY, { id: 'kept', text: 'Kept' }, { id: 'gone', text: 'Gone' }] });
	const given = input({ name: 'Ada', description: 'Stale.', tasks: [{ id: 'daily', text: 'New words' }, { id: 'kept', text: 'Stale' }, { id: 'added', text: 'Added' }] });
	expect(mergeBot(saved, given, { fields: ['name'], tasks: ['daily', 'gone', 'added'] })).toMatchObject({
		name: 'Ada',
		description: 'Saved.',
		tasks: [{ id: 'daily', text: 'New words' }, { id: 'kept', text: 'Kept' }, { id: 'added', text: 'Added' }],
	});
});
