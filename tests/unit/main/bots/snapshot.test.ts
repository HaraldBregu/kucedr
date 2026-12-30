import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Bot } from '../../../../src/shared/bot';
import { KeyedMutex } from '../../../../src/main/agent/mutex';
import { SessionCoordinator } from '../../../../src/main/agent/session/coordinator';
import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { BotHarness } from '../../../../src/main/bots/harness';
import { botStore } from '../../../../src/main/bots/store';

jest.mock('../../../../src/main/bots/awake', () => ({ stayAwake: jest.fn() }));

const bot = (id: string, folder?: string): Bot => ({ id, name: id, description: '', avatar: { from: '#112233', to: '#112233', angle: 0, shadow: 'none' }, createdAt: '2026-01-01T00:00:00.000Z', folder }) as Bot;

afterEach(() => {
	pendingBots.clear();
	botStore().set('bots', []);
});

it('tells the page the folder a bot works in, when it has one of its own', () => {
	const folder = path.resolve('ada-files');
	botStore().set('bots', [bot('ada', folder), bot('ben')]);
	const bots = new BotHarness({ sandbox: {} as never, resources: new KeyedMutex(), sessions: new SessionCoordinator() });
	const [own, shared] = [randomUUID(), randomUUID()];
	pendingBots.set(own, 'ada');
	pendingBots.set(shared, 'ben');
	expect(bots.getSessionSnapshot(own).bot).toMatchObject({ id: 'ada', folder });
	expect(bots.getSessionSnapshot(shared).bot).toMatchObject({ id: 'ben' });
	expect(bots.getSessionSnapshot(shared).bot).not.toHaveProperty('folder');
	bots.leave();
});
