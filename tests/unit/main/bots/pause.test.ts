import type { Bot } from '../../../../src/shared/bot';
import { pauseBot } from '../../../../src/main/bots/pause';
import { botStore } from '../../../../src/main/bots/store';

const SINCE = '2026-01-01T09:00:00.000Z';
const bot = (id: string, more: Partial<Bot> = {}): Bot => ({ id, name: id, description: '', createdAt: SINCE, ...more }) as Bot;
const stored = (id: string): Bot | undefined => botStore().get('bots').find((item) => item.id === id);

it('pauses one bot and lets it go on', () => {
	botStore().set('bots', [bot('one'), bot('two')]);

	pauseBot('one', true);
	expect(stored('one')).toEqual({ ...bot('one'), paused: true });
	expect(stored('two')).toEqual(bot('two'));

	pauseBot('one', false);
	expect(stored('one')).toEqual(bot('one'));
	expect(stored('one')).not.toHaveProperty('paused');
});

it('counts the schedules anew when the bot goes on, so that no missed time is caught up', () => {
	const tasks: Bot['tasks'] = [
		{ id: 'daily', text: 'Look at the issues', trigger: { kind: 'schedule', cron: '0 9 * * *', since: SINCE } },
		{ id: 'files', text: 'Read what is new', trigger: { kind: 'files', folder: 'inbox' } },
		{ id: 'by-hand', text: 'Tidy up' },
	];
	botStore().set('bots', [bot('one', { tasks })]);

	pauseBot('one', true);
	expect(stored('one')?.tasks).toEqual(tasks);

	const before = Date.now();
	pauseBot('one', false);
	const [daily, ...others] = stored('one')?.tasks ?? [];
	expect(Date.parse((daily.trigger as { since: string }).since)).toBeGreaterThanOrEqual(before);
	expect(daily).toMatchObject({ id: 'daily', trigger: { kind: 'schedule', cron: '0 9 * * *' } });
	expect(others).toEqual(tasks.slice(1));
});

it('changes nothing when the bot is that way already', () => {
	const tasks: Bot['tasks'] = [{ id: 'daily', text: 'Look at the issues', trigger: { kind: 'schedule', cron: '0 9 * * *', since: SINCE } }];
	botStore().set('bots', [bot('one', { tasks }), bot('two', { paused: true })]);

	pauseBot('one', false);
	pauseBot('two', true);
	expect(botStore().get('bots')).toEqual([bot('one', { tasks }), bot('two', { paused: true })]);
});
