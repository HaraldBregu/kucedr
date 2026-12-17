import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../src/main/browser/write', () => ({ writeFileAtomic: jest.fn() }));
jest.mock('../../../../src/main/vault/seal', () => ({ seal: (content: string) => content }));
jest.mock('../../../../src/main/vault/read', () => ({ readSealed: jest.fn() }));
jest.mock('../../../../src/main/coding/location', () => ({
	codingSessionsLocation: () => '/nonexistent',
}));

import { CodingSessions } from '../../../../src/main/coding/background';
import type { Coder } from '../../../../src/main/coding/coding';
import type { CodingResponseEvent, CodingRunResult } from '../../../../src/shared/coding_types';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function fixture() {
	let count = 0;
	const ends: (() => void)[] = [];
	const coder = {
		signedInHarnesses: () => [{ id: 'claude', type: 'claude', name: 'Claude' }],
		getSettings: () => ({
			runtime: 'claude',
			modelId: 'model',
			thinkingLevel: 'medium',
			toolMode: 'coding',
		}),
		listHarnesses: () => [],
		cancel: jest.fn(),
		send: (
			_owner: number,
			runId: string,
			_request: unknown,
			emit: (event: CodingResponseEvent) => void
		) => {
			emit({
				type: 'status',
				status: 'started',
				runId,
				sessionId: `s${++count}`,
				projectId: 'p',
			} as CodingResponseEvent);
			return new Promise<CodingRunResult>((resolve) =>
				ends.push(() => resolve({ projectId: 'p', sessionId: `s${count}`, output: '' }))
			);
		},
	};
	const sessions = new CodingSessions(coder as unknown as Coder);
	const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'coding-claim-')));
	const folder = (name: string): string => {
		const made = path.join(root, name);
		mkdirSync(made, { recursive: true });
		return made;
	};
	return { sessions, root, folder, ends };
}

it('queues a writing session in a sibling folder of the same git repository until the first ends', async () => {
	const { sessions, folder, ends } = fixture();
	folder('repo/.git');
	const first = await sessions.start('chat', { folder: folder('repo/a'), task: 'one', workspaceId: 'w' });
	await expect(
		sessions.start('chat', { folder: folder('repo/b'), task: 'two', workspaceId: 'w' })
	).resolves.toMatchObject({ status: 'queued', waitsFor: first.session });
	await expect(
		sessions.start('chat', {
			folder: folder('repo/b'),
			task: 'two',
			review: true,
			workspaceId: 'w',
		})
	).resolves.toMatchObject({ status: 'queued', waitsFor: first.session });
	ends[0]();
	for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
	expect(sessions.activity().sessions.map((entry) => entry.status).sort()).toEqual(['idle', 'queued', 'running']);
});

it('lets read-only sessions share a repository and lets separate repositories run side by side', async () => {
	const { sessions, folder } = fixture();
	folder('repo/.git');
	folder('other/.git');
	await sessions.start('chat', {
		folder: folder('repo/a'),
		task: 'one',
		review: true,
		workspaceId: 'w',
	});
	await expect(
		sessions.start('chat', {
			folder: folder('repo/b'),
			task: 'two',
			review: true,
			workspaceId: 'w',
		})
	).resolves.toMatchObject({ status: 'running' });
	await expect(
		sessions.start('chat', { folder: folder('other'), task: 'three', workspaceId: 'w' })
	).resolves.toMatchObject({ status: 'running' });
});

it('names the writing session that holds a path, and not a read-only one or one of another workspace', async () => {
	const { sessions, folder } = fixture();
	const writing = folder('writing');
	const review = folder('review');
	const elsewhere = folder('elsewhere');
	const { session } = await sessions.start('chat', { folder: writing, task: 'one', workspaceId: 'w' });
	await sessions.start('chat', { folder: review, task: 'two', review: true, workspaceId: 'w' });
	await sessions.start('chat', { folder: elsewhere, task: 'three', workspaceId: 'other' });
	expect(sessions.holder('w', [path.join(writing, 'src', 'new.ts')])).toEqual({
		session,
		folder: writing,
	});
	expect(sessions.holder('w', [path.join(review, 'file.ts')])).toBeUndefined();
	expect(sessions.holder('w', [path.join(elsewhere, 'file.ts')])).toBeUndefined();
});
