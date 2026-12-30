import type { Bot, BotTask } from '../../../../src/shared/bot';
import { createBot } from '../../../../src/main/bots/create';
import { pauseTask } from '../../../../src/main/bots/pause';
import { botStore } from '../../../../src/main/bots/store';

const SINCE = '2026-01-01T09:00:00.000Z';
const DAILY: BotTask = { id: 'daily', text: 'Look at the issues', trigger: { kind: 'schedule', cron: '0 9 * * *', since: SINCE } };
const FILES: BotTask = { id: 'files', text: 'Read what is new', trigger: { kind: 'files', folder: 'inbox' } };
const bot = (id: string, tasks?: BotTask[]): Bot => ({ id, name: id, description: '', createdAt: SINCE, ...(tasks ? { tasks } : {}) }) as Bot;
const stored = (id: string): Bot | undefined => botStore().get('bots').find((item) => item.id === id);

it('pauses one task of one bot and lets it go on', () => {
	botStore().set('bots', [bot('one', [DAILY, FILES]), bot('two', [{ ...FILES, id: 'files-2' }]), bot('three')]);

	pauseTask('one', 'files', true);
	expect(stored('one')?.tasks).toEqual([DAILY, { ...FILES, paused: true }]);
	expect(stored('two')).toEqual(bot('two', [{ ...FILES, id: 'files-2' }]));

	pauseTask('one', 'files', false);
	expect(stored('one')).toEqual(bot('one', [DAILY, FILES]));
	expect(stored('one')?.tasks?.[1]).not.toHaveProperty('paused');
});

it('counts a schedule anew when it goes on, so that no missed time is caught up', () => {
	botStore().set('bots', [bot('one', [DAILY, { ...DAILY, id: 'other' }])]);
	pauseTask('one', 'daily', true);
	expect(stored('one')?.tasks?.[0]).toEqual({ ...DAILY, paused: true });

	const before = Date.now();
	pauseTask('one', 'daily', false);
	const [daily, other] = stored('one')?.tasks ?? [];
	expect(Date.parse((daily.trigger as { since: string }).since)).toBeGreaterThanOrEqual(before);
	expect(other).toEqual({ ...DAILY, id: 'other' });
});

it('changes nothing when the task is that way already', () => {
	const bots = [bot('one', [DAILY, { ...FILES, paused: true }])];
	botStore().set('bots', bots);
	pauseTask('one', 'daily', false);
	pauseTask('one', 'files', true);
	expect(botStore().get('bots')).toEqual(bots);
});

it('stays paused in a bot made from another one, unless the task no longer starts by itself', () => {
	botStore().set('bots', []);
	const avatar = { from: '#112233', to: '#445566', angle: 90, shadow: 'none' as const };
	const { id } = createBot({ name: 'Copy', description: '', avatar, tasks: [{ ...DAILY, id: 'a', paused: true }, { ...DAILY, id: 'b' }, { id: 'c', text: 'By hand', paused: true }] });
	expect(stored(id)?.tasks?.map(({ paused }) => paused)).toEqual([true, undefined, undefined]);
});
