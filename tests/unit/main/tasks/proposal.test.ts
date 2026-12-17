import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { PersistedTaskState, TaskProposal } from '../../../../src/main/tasks/tasks_types';

const mockStore: { state: PersistedTaskState } = { state: { schedules: [] } as unknown as PersistedTaskState };

jest.mock('../../../../src/main/tasks/tasks_store', () => ({
	getTaskState: () => mockStore.state,
	setTaskState: (value: PersistedTaskState) => {
		mockStore.state = value;
	},
}));

import { acceptProposal } from '../../../../src/main/tasks/tasks_accept';
import { collect } from '../../../../src/main/tasks/tasks_collect';
import { prepare } from '../../../../src/main/tasks/tasks_prepare';
import { proposalDir } from '../../../../src/main/tasks/tasks_proposal_dir';

const scheduleId = randomUUID();
const proposalId = randomUUID();
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;
let root: string;
let dir: string;
let work: string;

const stored = (): TaskProposal => mockStore.state.schedules[0]!.runs![0]!.proposal!;
const read = (file: string): Promise<string> => fs.readFile(path.join(root, file), 'utf8');
const missing = (target: string): Promise<boolean> =>
	fs.access(target).then(
		() => false,
		() => true
	);

async function propose(change: () => Promise<void>): Promise<TaskProposal> {
	work = await prepare(root, dir);
	await change();
	const proposal = (await collect(proposalId, dir, root))!;
	mockStore.state = {
		schedules: [{ id: scheduleId, name: 'Task', runs: [{ at: '2026-12-17T10:00:00.000Z', proposal }] }],
	} as unknown as PersistedTaskState;
	return proposal;
}

beforeEach(async () => {
	base = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-proposal-'));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	root = path.join(base, 'workspace');
	dir = proposalDir(scheduleId, proposalId);
	await fs.mkdir(root, { recursive: true });
	await fs.writeFile(path.join(root, 'a.txt'), 'one\ntwo\nthree\n');
});

afterEach(async () => {
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	await fs.rm(base, { recursive: true, force: true });
});

describe('proposed changes under review', () => {
	it('lists every file of a 201-file proposal and says the preview is cut', async () => {
		const proposal = await propose(async () => {
			for (let index = 0; index < 201; index += 1) {
				await fs.writeFile(path.join(work, `new-${String(index).padStart(3, '0')}.txt`), 'x'.repeat(150));
			}
		});
		expect(proposal.files).toHaveLength(201);
		expect(proposal.diff.length).toBe(20_000);
	});

	it('writes nothing when a file was added or altered after the review', async () => {
		await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		await fs.writeFile(path.join(work, 'a.txt'), 'not reviewed\n');
		await fs.writeFile(path.join(work, 'late.txt'), 'not reviewed');
		await acceptProposal(scheduleId, proposalId).catch(() => undefined);
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
		expect(await missing(path.join(root, 'late.txt'))).toBe(true);
	});

	it('writes nothing for a proposal that is no longer pending', async () => {
		await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		stored().state = 'discarded';
		await expect(acceptProposal(scheduleId, proposalId)).rejects.toThrow('no longer pending');
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
	});

	it('writes nothing for an expired proposal', async () => {
		await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		await fs.rm(dir, { recursive: true, force: true });
		await expect(acceptProposal(scheduleId, proposalId)).rejects.toThrow('expired');
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
	});

	it('keeps a local edit made meanwhile and the skipped change', async () => {
		await propose(async () => {
			await fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n');
			await fs.writeFile(path.join(work, 'b.txt'), 'new');
		});
		await fs.writeFile(path.join(root, 'a.txt'), 'a local edit made meanwhile\n');
		const result = await acceptProposal(scheduleId, proposalId);
		expect(result).toMatchObject({ state: 'accepted', applied: 1, skipped: 1 });
		expect(await read('a.txt')).toBe('a local edit made meanwhile\n');
		expect(await read('b.txt')).toBe('new');
		expect(await fs.readFile(path.join(dir, 'work', 'a.txt'), 'utf8')).toBe('one\n2\nthree\n');
	});
});
