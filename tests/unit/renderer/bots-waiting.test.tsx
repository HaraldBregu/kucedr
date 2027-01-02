import { render, screen } from '@testing-library/react';
import { List } from '../../../src/renderer/src/bots/List';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
import type { Bot, BotChats } from '../../../src/shared/bot';
import { flush } from './flush';

jest.mock('../../../src/renderer/src/pages/home/bots/Edit', () => ({ BotEdit: () => null }));

const bot = (name: string): Bot => ({ id: name, name, description: `${name} at rest`, avatar: {}, createdAt: '' }) as Bot;
const chat = { id: 'a', title: 'Chat', createdAtMs: 1, category: 'main' } as AgentSessionSummary;
const off = () => (): void => undefined;

it('marks a bot that waits for the user in a background chat, which the list of its chats leaves out', async () => {
	const all: BotChats[] = [{ bot: bot('Ada'), chats: [chat], needs: 'Which colour?' }, { bot: bot('Adam'), chats: [chat] }];
	Object.defineProperty(window, 'bots', { configurable: true, value: { all: async () => all } });
	Object.defineProperty(window, 'agent', { configurable: true, value: { onSessionsChanged: off, onRunStarted: off, onOpenSession: off } });
	Object.defineProperty(window, 'workspaces', { configurable: true, value: { list: async () => ({ current: 'default', workspaces: [] }), onChanged: off } });
	Object.defineProperty(window, 'app', { configurable: true, value: { getFollows: async () => false, onFollowsChanged: off } });
	Object.defineProperty(window, 'win', { configurable: true, value: { isFullScreen: async () => false, isMaximized: async () => false, onFullScreenChange: off, onMaximizeChange: off } });
	render(<List onSelect={jest.fn()} onLoaded={jest.fn()} />);
	await flush();
	expect(screen.getByText('Ada').closest('li')).toContainElement(screen.getByTitle('Which colour?'));
	expect(screen.getAllByTitle('Which colour?')).toHaveLength(1);
});
