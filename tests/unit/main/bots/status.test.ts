import { listBots } from '../../../../src/main/bots/list';
import { markBot } from '../../../../src/main/bots/status';
import { botStore } from '../../../../src/main/bots/store';
import type { Bot, BotStatus } from '../../../../src/shared/bot';

const at = (session: string, task: string): BotStatus => ({ session, kind: 'chat', task, since: '2026-01-01T00:00:00.000Z' });
const saved = (): string => JSON.stringify(botStore().store);

it('shows what a bot works on without writing the words of the user to its file', () => {
	botStore().set('bots', [{ id: 'one', name: 'Engel', description: 'Reads the mail.', createdAt: '' } as Bot, { id: 'two', name: 'Ada', description: '', createdAt: '' } as Bot]);
	markBot('one', 'a', at('a', 'Ask Dr. Rossi about my test'));
	markBot('one', 'b', at('b', 'Write to the bank'));
	expect(listBots().map(({ status }) => status)).toEqual([{ ...at('a', 'Ask Dr. Rossi about my test'), count: 2 }, undefined]);
	expect(botStore().get('bots')[0].status).toEqual({ ...at('a', ''), count: 2 });
	expect(saved()).not.toMatch(/Rossi|bank/);
	markBot('one', 'a');
	expect(listBots()[0].status).toEqual({ ...at('b', 'Write to the bank'), count: 1 });
	expect(saved()).not.toMatch(/Rossi|bank/);
	markBot('one', 'b');
	expect(listBots()[0]).not.toHaveProperty('status');
});
