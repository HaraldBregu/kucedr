import { randomUUID } from 'node:crypto';
import type { Bot } from '../../../../src/shared/bot';

const registerCommandWithEvent = jest.fn();
const assertTrusted = jest.fn();

jest.mock('../../../../src/main/ipc/core/gateway', () => ({
	registerCommandWithEvent,
	registerQueryWithEvent: jest.fn(),
}));
jest.mock('../../../../src/main/ipc/core/trusted', () => ({
	TrustedRenderer: jest.fn().mockImplementation(() => ({ assert: assertTrusted })),
}));

import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { botStore } from '../../../../src/main/bots/store';
import { BotsIpc } from '../../../../src/main/ipc/bots';
import { BotChannels } from '../../../../src/shared/ipc_channels_definitions';

const event = { sender: { id: 1 } };
const pause = jest.fn();
const bot = (id: string, workspace?: string): Bot => ({ id, name: id, description: '', createdAt: '2026-01-01T00:00:00.000Z', ...(workspace ? { workspace } : {}) }) as Bot;
const call = (...args: unknown[]): unknown => registerCommandWithEvent.mock.calls.find(([channel]) => channel === BotChannels.pause)?.[1](event, ...args);

beforeEach(() => {
	assertTrusted.mockReset();
	botStore().set('bots', [bot('one'), bot('two'), bot('away', 'another-workspace')]);
	new BotsIpc().register({ windows: {} as never, apps: {} as never, bots: { pause } as never });
});

it('pauses a bot of the workspace and lets it go on', () => {
	call('one', true);
	call('one', false);
	expect(pause.mock.calls).toEqual([
		['one', true, undefined],
		['one', false, undefined],
	]);
});

it('pauses one chat of the bot', () => {
	const session = randomUUID();
	pendingBots.set(session, 'one');
	call('one', true, session);
	expect(pause).toHaveBeenCalledWith('one', true, session);
});

it.each([
	['a bot that is not there', ['gone', true], 'Bot not found.'],
	['a bot of another workspace', ['away', true], 'Bot not found.'],
	['a chat of no bot', ['one', true, randomUUID()], 'Invalid chat id.'],
	['a chat id that is none', ['one', true, { toString: () => '../one' }], 'Invalid chat id.'],
])('refuses %s', (_name, args, message) => {
	expect(() => call(...args)).toThrow(message);
	expect(pause).not.toHaveBeenCalled();
});

it('refuses the chat of another bot', () => {
	const session = randomUUID();
	pendingBots.set(session, 'two');
	expect(() => call('one', true, session)).toThrow('Invalid chat id.');
	expect(pause).not.toHaveBeenCalled();
});

it('answers only the pages of the app', () => {
	assertTrusted.mockImplementation(() => {
		throw new Error('Privileged IPC is unavailable to this renderer.');
	});
	expect(() => call('one', true)).toThrow('Privileged IPC is unavailable to this renderer.');
	expect(pause).not.toHaveBeenCalled();
});
