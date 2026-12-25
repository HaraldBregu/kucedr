import type { AgentSessionSummary } from '../../../../src/shared/agent_types';
import { sweepChats } from '../../../../src/main/retention/sweep';

jest.mock('../../../../src/main/retention/state', () => ({ getChatRetention: () => 30 }));
jest.mock('../../../../src/main/agent/permissions/prune', () => ({ pruneUses: jest.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const chat = (id: string, more: Partial<AgentSessionSummary> = {}): AgentSessionSummary => ({ id, createdAtMs: NOW - 31 * DAY, category: 'main', ...more });

it('deletes only old chats that nobody works in or has paused or pinned', async () => {
	const deleteSession = jest.fn(async (_id: string) => undefined);
	const listSessions = () => [
		chat('old'),
		chat('new', { createdAtMs: NOW - 29 * DAY }),
		chat('used', { lastMessageAtMs: NOW - DAY }),
		chat('pinned', { pinned: true }),
		chat('at work', { runStatus: 'running' }),
		chat('paused', { paused: true }),
	];

	expect(await sweepChats({ listSessions, deleteSession }, NOW)).toBe(1);
	expect(deleteSession.mock.calls).toEqual([['old']]);
});
