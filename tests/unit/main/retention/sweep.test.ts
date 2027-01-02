import type { AgentSessionSummary } from '../../../../src/shared/agent_types';
import { pruneUses } from '../../../../src/main/agent/permissions/prune';
import { startRetention } from '../../../../src/main/retention/schedule';
import { getChatRetention } from '../../../../src/main/retention/state';
import { sweepChats } from '../../../../src/main/retention/sweep';
import { isVaultLocked } from '../../../../src/main/vault/locked';
import { currentWorkspace } from '../../../../src/main/workspaces/current';

jest.mock('../../../../src/main/retention/state', () => ({ getChatRetention: jest.fn(() => 30) }));
jest.mock('../../../../src/main/agent/permissions/prune', () => ({ pruneUses: jest.fn() }));
jest.mock('../../../../src/main/vault/locked', () => ({ isVaultLocked: jest.fn(() => false) }));
jest.mock('../../../../src/main/workspaces/read', () => ({ readWorkspaces: () => [{ id: 'shop', name: 'Shop' }, { id: 'lab', name: 'Lab' }] }));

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
		chat('terminal', { program: 'shell' }),
	];

	expect(await sweepChats({ listSessions, deleteSession }, NOW)).toBe(1);
	expect(deleteSession.mock.calls).toEqual([['old']]);
});

it('takes the last use of a terminal chat for its age, and keeps one whose program tells of no turn', async () => {
	const deleteSession = jest.fn(async (_id: string) => undefined);
	const old = NOW - 31 * DAY;
	const listSessions = () => [
		chat('unused program', { program: 'claude', lastMessageAtMs: old, updatedAtMs: old }),
		chat('running program', { program: 'claude', lastMessageAtMs: old, updatedAtMs: NOW - DAY }),
		chat('program without turns', { program: 'opencode', updatedAtMs: old }),
		chat('renamed chat', { lastMessageAtMs: old, updatedAtMs: NOW - DAY }),
	];

	expect(await sweepChats({ listSessions, deleteSession }, NOW)).toBe(2);
	expect(deleteSession.mock.calls).toEqual([['unused program'], ['renamed chat']]);
});

it('deletes nothing when chats are kept for good', async () => {
	jest.mocked(getChatRetention).mockReturnValueOnce(0);
	const deleteSession = jest.fn();

	expect(await sweepChats({ listSessions: () => [chat('old')], deleteSession }, NOW)).toBe(0);
	expect(deleteSession).not.toHaveBeenCalled();
	expect(pruneUses).not.toHaveBeenCalled();
});

it('goes through every workspace at start and each hour, also when one fails, and waits while the vault is locked', async () => {
	jest.useFakeTimers();
	const seen: string[] = [];
	const listSessions = (): AgentSessionSummary[] => {
		const { id } = currentWorkspace();
		seen.push(id);
		if (id === 'shop') throw new Error('No folder');
		return [];
	};
	const error = jest.fn();
	jest.mocked(isVaultLocked).mockReturnValueOnce(true);
	startRetention({ listSessions, deleteSession: jest.fn() }, { error } as never);
	await jest.advanceTimersByTimeAsync(59 * 60 * 1000);
	expect(seen).toEqual([]);
	await jest.advanceTimersByTimeAsync(60 * 1000);
	expect(seen).toEqual(['default', 'shop', 'lab']);
	expect(error).toHaveBeenCalledTimes(1);
	jest.useRealTimers();
});
