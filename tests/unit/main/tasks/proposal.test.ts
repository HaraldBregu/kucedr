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
import { apply } from '../../../../src/main/tasks/tasks_apply';
import { collect } from '../../../../src/main/tasks/tasks_collect';
import { inspectProposal } from '../../../../src/main/tasks/tasks_inspect';
import { readManifest } from '../../../../src/main/tasks/tasks_manifest';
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
	it('lists every file of a 201-file proposal, marks the cut preview and applies what is listed', async () => {
		const name = (index: number): string => `new-${String(index).padStart(3, '0')}.txt`;
		const proposal = await propose(async () => {
			for (let index = 0; index < 201; index += 1) {
				await fs.writeFile(path.join(work, name(index)), `${index}:${'x'.repeat(150)}`);
			}
		});
		expect(proposal.files.map((file) => file.path)).toEqual(Array.from({ length: 201 }, (_, index) => name(index)));
		expect(proposal.diff).toHaveLength(20_000);
		expect(proposal.truncated).toBe(true);
		expect(proposal.diff).not.toContain('+200:');
		expect(await inspectProposal(scheduleId, proposalId, name(200))).toContain('+200:');
		const accepted = await acceptProposal(scheduleId, proposalId, proposal.digest!);
		expect(accepted).toMatchObject({ state: 'accepted', applied: 201, skipped: 0 });
		expect((await fs.readdir(root)).sort()).toEqual(['a.txt', ...proposal.files.map((file) => file.path)]);
	});

	it('does not mark a complete preview as cut', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		expect(proposal.truncated).toBe(false);
	});

	it('writes nothing when a file was added or altered after the review, and asks for a new one', async () => {
		const reviewed = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		await fs.writeFile(path.join(work, 'a.txt'), 'not reviewed\n');
		await fs.writeFile(path.join(work, 'late.txt'), 'not reviewed');
		const changed = await acceptProposal(scheduleId, proposalId, reviewed.digest!);
		expect(changed.state).toBe('pending');
		expect(changed.digest).not.toBe(reviewed.digest);
		expect(changed.files.map((file) => file.path)).toEqual(['a.txt', 'late.txt']);
		expect(changed.diff).toContain('+not reviewed');
		expect(stored()).toEqual(changed);
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
		expect(await missing(path.join(root, 'late.txt'))).toBe(true);
		expect(await acceptProposal(scheduleId, proposalId, changed.digest!)).toMatchObject({ applied: 2 });
		expect(await read('late.txt')).toBe('not reviewed');
	});

	it('does not copy a file whose content is not the reviewed one', async () => {
		await propose(() => fs.writeFile(path.join(work, 'b.txt'), 'new'));
		const file = { path: 'b.txt', status: 'added' } as const;
		expect(await apply(dir, root, await readManifest(dir), file, 'f'.repeat(64))).toBe(false);
		expect(await missing(path.join(root, 'b.txt'))).toBe(true);
	});

	it('writes nothing for a proposal that is no longer pending', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		stored().state = 'discarded';
		await expect(acceptProposal(scheduleId, proposalId, proposal.digest!)).rejects.toThrow('no longer pending');
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
	});

	it('lets one of two approvals through', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		const accept = (): Promise<TaskProposal> => acceptProposal(scheduleId, proposalId, proposal.digest!);
		const [first, second] = await Promise.allSettled([accept(), accept()]);
		expect(first).toMatchObject({ status: 'fulfilled', value: { state: 'accepted', applied: 1, skipped: 0 } });
		expect(second).toMatchObject({ status: 'rejected', reason: { message: 'This proposal is no longer pending.' } });
		await fs.writeFile(path.join(root, 'a.txt'), 'edited after the approval\n');
		await expect(accept()).rejects.toThrow('no longer pending');
		expect(await read('a.txt')).toBe('edited after the approval\n');
	});

	it('writes nothing for an expired proposal', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		await fs.rm(dir, { recursive: true, force: true });
		await expect(acceptProposal(scheduleId, proposalId, proposal.digest!)).rejects.toThrow('expired');
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
	});

	it('keeps a local edit made meanwhile and the skipped change', async () => {
		const proposal = await propose(async () => {
			await fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n');
			await fs.writeFile(path.join(work, 'b.sh'), 'new', { mode: 0o755 });
		});
		await fs.writeFile(path.join(root, 'a.txt'), 'a local edit made meanwhile\n');
		const accepted = await acceptProposal(scheduleId, proposalId, proposal.digest!);
		expect(accepted).toMatchObject({ state: 'accepted', applied: 1, skipped: 1 });
		expect(accepted.files).toEqual([
			{ path: 'a.txt', status: 'modified', skipped: true },
			{ path: 'b.sh', status: 'added' },
		]);
		expect(await read('a.txt')).toBe('a local edit made meanwhile\n');
		expect(await read('b.sh')).toBe('new');
		expect((await fs.stat(path.join(root, 'b.sh'))).mode & 0o777).toBe(0o755);
		expect(await inspectProposal(scheduleId, proposalId, 'a.txt')).toContain('+2');
		await expect(inspectProposal(scheduleId, proposalId, path.join('..', 'manifest.json'))).rejects.toThrow(
			'Invalid task proposal.'
		);
	});

	it('removes the copy once every change was copied back', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		await acceptProposal(scheduleId, proposalId, proposal.digest!);
		expect(await read('a.txt')).toBe('one\n2\nthree\n');
		expect(await missing(dir)).toBe(true);
	});
});
