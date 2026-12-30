import type { Bot, BotRun } from '../../../../src/shared/bot';
import { recordRun } from '../../../../src/main/bots/ran';
import { botStore } from '../../../../src/main/bots/store';

const run = (session: string, more: Partial<BotRun> = {}): BotRun => ({ at: '2026-01-01T00:00:00.000Z', session, trigger: 'manual', durationMs: 1, ...more });
const runs = (): readonly BotRun[] => botStore().get('bots')[0].runs ?? [];

beforeEach(() => botStore().set('bots', [{ id: 'one', name: 'one', description: '', createdAt: '' } as Bot, { id: 'two', name: 'two', description: '', createdAt: '' } as Bot]));

it('keeps the latest twenty runs of a bot, newest first', () => {
	for (let count = 0; count < 25; count++) recordRun('one', run(`s${count}`));
	expect(runs().map(({ session }) => session)).toEqual(Array.from({ length: 20 }, (_, index) => `s${24 - index}`));
	expect(botStore().get('bots')[1]).not.toHaveProperty('runs');
});

it('keeps the last three of each task past those, for its pause after failures', () => {
	for (let count = 0; count < 5; count++) recordRun('one', run(`d${count}`, { task: 'daily', error: 'x' }));
	for (let count = 0; count < 20; count++) recordRun('one', run(`s${count}`));
	expect(runs().slice(20).map(({ session }) => session)).toEqual(['d4', 'd3', 'd2']);
});

it('keeps one run of a task once, as it ended last', () => {
	recordRun('one', run('s', { task: 'daily', error: 'x' }));
	recordRun('one', run('s', { task: 'daily' }));
	recordRun('one', run('s', { task: 'other' }));
	recordRun('one', run('s'));
	expect(runs()).toEqual([run('s'), run('s', { task: 'other' }), run('s', { task: 'daily' })]);
});
