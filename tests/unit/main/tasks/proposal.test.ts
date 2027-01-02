import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { PersistedTaskState, TaskProposal, TaskRunner, TaskSchedule } from '../../../../src/main/tasks/tasks_types';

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
import { discardProposal } from '../../../../src/main/tasks/tasks_discard';
import { inspectProposal } from '../../../../src/main/tasks/tasks_inspect';
import { readManifest } from '../../../../src/main/tasks/tasks_manifest';
import { ended } from '../../../../src/main/tasks/tasks_module_state';
import { prepare } from '../../../../src/main/tasks/tasks_prepare';
import { proposalDir } from '../../../../src/main/tasks/tasks_proposal_dir';
import { propose as runOnCopy } from '../../../../src/main/tasks/tasks_propose';
import { pruneProposals } from '../../../../src/main/tasks/tasks_prune';
import { acceptChange } from '../../../../src/main/tasks/tasks_trigger_accept';
import { workspacesFile } from '../../../../src/main/workspaces/file';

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
	}, 30_000);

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

	it('does not write through a folder the user replaced with a link meanwhile', async () => {
		await fs.mkdir(path.join(root, 'notes'));
		await fs.writeFile(path.join(root, 'notes', 'b.txt'), 'one');
		const proposal = await propose(() => fs.writeFile(path.join(work, 'notes', 'b.txt'), 'changed'));
		await fs.rename(path.join(root, 'notes'), path.join(base, 'moved'));
		await fs.symlink(path.join(base, 'moved'), path.join(root, 'notes'));
		expect(await acceptProposal(scheduleId, proposalId, proposal.digest!)).toMatchObject({ applied: 0, skipped: 1 });
		expect(await fs.readFile(path.join(base, 'moved', 'b.txt'), 'utf8')).toBe('one');
	});

	it('gives a changed file the mode the task gave it', async () => {
		const proposal = await propose(async () => {
			await fs.writeFile(path.join(work, 'a.txt'), 'changed\n');
			await fs.chmod(path.join(work, 'a.txt'), 0o755);
		});
		await acceptProposal(scheduleId, proposalId, proposal.digest!);
		expect((await fs.stat(path.join(root, 'a.txt'))).mode & 0o777).toBe(0o755);
	});

	it('shows no text of a binary file', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.bin'), Buffer.from([1, 0, 2])));
		expect(proposal.diff).toBe('Binary or large file a.bin added');
	});

	it('does not overwrite a file the user made meanwhile where the task made one', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'b.txt'), 'by the task'));
		await fs.writeFile(path.join(root, 'b.txt'), 'by the user');
		expect(await acceptProposal(scheduleId, proposalId, proposal.digest!)).toMatchObject({ applied: 0, skipped: 1 });
		expect(await read('b.txt')).toBe('by the user');
	});

	it('goes back into the folder the run worked on, not the one the task has now', async () => {
		const first = path.join(base, 'first');
		await fs.mkdir(first);
		await fs.writeFile(path.join(first, 'a.txt'), 'first\n');
		work = await prepare(first, dir);
		await fs.writeFile(path.join(work, 'a.txt'), 'changed\n');
		const proposal = (await collect(proposalId, dir, first))!;
		mockStore.state = {
			schedules: [{ id: scheduleId, name: 'Task', folder: root, runs: [{ at: '2026-12-17T10:00:00.000Z', proposal }] }],
		} as unknown as PersistedTaskState;
		expect(await acceptProposal(scheduleId, proposalId, proposal.digest!)).toMatchObject({ applied: 1 });
		expect(await fs.readFile(path.join(first, 'a.txt'), 'utf8')).toBe('changed\n');
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
	});

	it('starts the task no more by the files an approval writes', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		ended.delete(scheduleId);
		await acceptProposal(scheduleId, proposalId, proposal.digest!);
		const change = { running: false, endedAt: ended.get(scheduleId), now: Date.now() };
		expect(acceptChange({ folder: '' }, 'a.txt', change)).toBe(false);
	});

	it('discards the changes with their copy, once', async () => {
		await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		expect(await discardProposal(scheduleId, proposalId)).toMatchObject({ state: 'discarded' });
		expect(await missing(dir)).toBe(true);
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
		await expect(discardProposal(scheduleId, proposalId)).rejects.toThrow('no longer pending');
	});

	it.each(['..', '../../settings', 'not-an-id', ''])('refuses "%s" as an id, which names a folder', (id) => {
		expect(() => proposalDir(id)).toThrow('Invalid task proposal.');
		expect(() => proposalDir(scheduleId, id)).toThrow('Invalid task proposal.');
	});

	it('removes the copy once every change was copied back', async () => {
		const proposal = await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'one\n2\nthree\n'));
		await acceptProposal(scheduleId, proposalId, proposal.digest!);
		expect(await read('a.txt')).toBe('one\n2\nthree\n');
		expect(await missing(dir)).toBe(true);
	});
});

describe('the copy a run works on', () => {
	it('leaves out excluded folders, links, .git and node_modules', async () => {
		for (const folder of ['private', '.git', 'node_modules', 'notes']) {
			await fs.mkdir(path.join(root, folder));
			await fs.writeFile(path.join(root, folder, 'file.txt'), folder);
		}
		await fs.writeFile(path.join(base, 'secret.txt'), 'outside');
		await fs.symlink(path.join(base, 'secret.txt'), path.join(root, 'link.txt'));
		work = await prepare(root, dir, [path.join(root, 'private')]);
		expect((await fs.readdir(work)).sort()).toEqual(['a.txt', 'notes']);
		expect(await collect(proposalId, dir, root)).toBeUndefined();
		expect(await missing(dir)).toBe(true);
	});

	it('leaves out an excluded folder that is named through a link to the workspace', async () => {
		await fs.mkdir(path.join(root, 'private'));
		await fs.writeFile(path.join(root, 'private', 'diary.txt'), 'private');
		const shortcut = path.join(base, 'shortcut');
		await fs.symlink(root, shortcut, 'junction');
		work = await prepare(root, dir, [path.join(shortcut, 'private')]);
		expect(await fs.readdir(work)).toEqual(['a.txt']);
	});

	it('counts a file as changed only when its content is another', async () => {
		await fs.writeFile(path.join(root, 'large.bin'), '');
		await fs.truncate(path.join(root, 'large.bin'), 6 * 1024 * 1024);
		work = await prepare(root, dir);
		await fs.writeFile(path.join(work, 'a.txt'), 'one\ntwo\nthree\n');
		await fs.utimes(path.join(work, 'a.txt'), 1, 1);
		expect(await collect(proposalId, dir, root)).toBeUndefined();
	});

	it('is not made of a folder that is too large, and leaves nothing of it behind', async () => {
		await fs.writeFile(path.join(root, 'large.bin'), '');
		await fs.truncate(path.join(root, 'large.bin'), 201 * 1024 * 1024);
		await expect(prepare(root, dir)).rejects.toThrow();
		expect(await missing(dir)).toBe(true);
	});

	it('is deleted 14 days after it was made', async () => {
		const day = 24 * 60 * 60 * 1000;
		await propose(() => fs.writeFile(path.join(work, 'a.txt'), 'changed'));
		await pruneProposals(Date.now() + 13 * day);
		expect(await missing(dir)).toBe(false);
		await pruneProposals(Date.now() + 15 * day);
		expect(await missing(dir)).toBe(true);
	});
});

describe('a run on a copy', () => {
	const usage = { tokens: 10, costMicros: 5, unknownCalls: 0 };
	const schedule = (): TaskSchedule => ({ id: scheduleId, name: 'Task', prompt: 'Do it', folder: root, propose: true }) as unknown as TaskSchedule;
	const start = (run: TaskRunner, controller = new AbortController()) => runOnCopy(run, schedule(), controller.signal, proposalId);
	const change: TaskRunner = async (_schedule, _signal, options) => {
		await fs.writeFile(path.join(options!.files!, 'a.txt'), 'changed');
		return { result: 'Done', usage };
	};

	it('changes the copy, not the files of the user, and brings back what to review', async () => {
		await expect(start(change)).resolves.toMatchObject({ result: 'Done', usage, proposal: { id: proposalId, files: [{ path: 'a.txt', status: 'modified' }] } });
		expect(await read('a.txt')).toBe('one\ntwo\nthree\n');
	});

	it('holds nothing of the folders the workspace leaves out, and takes the place of copies nobody reviewed for 14 days', async () => {
		const workspaceId = randomUUID();
		await fs.mkdir(path.join(base, 'settings'), { recursive: true });
		await fs.writeFile(workspacesFile(), JSON.stringify({ workspaces: [{ id: workspaceId, name: 'Project', folder: root, excluded: ['private'] }] }));
		await fs.mkdir(path.join(root, 'private'));
		await fs.writeFile(path.join(root, 'private', 'keys.txt'), 'secret');
		const old = proposalDir(scheduleId, randomUUID());
		await fs.mkdir(old, { recursive: true });
		await fs.utimes(old, 1, 1);
		let seen: string[] = [];
		await runOnCopy(
			async (_schedule, _signal, options) => {
				seen = await fs.readdir(options!.files!);
				return {};
			},
			{ ...schedule(), workspaceId },
			new AbortController().signal,
			proposalId
		);
		expect(seen).toEqual(['a.txt']);
		expect(await missing(old)).toBe(true);
	});

	it('keeps the changes of a run that failed', async () => {
		const result = await start(async (...args) => {
			await change(...args);
			throw new Error('model gone');
		});
		expect(result).toMatchObject({ error: 'model gone', proposal: { files: [{ path: 'a.txt' }] } });
	});

	it('leaves no copy when nothing was changed or the run was stopped before it began', async () => {
		await expect(start(async () => ({ result: 'Nothing to do', usage }))).resolves.toEqual({ result: 'Nothing to do', usage });
		expect(await missing(dir)).toBe(true);

		const controller = new AbortController();
		controller.abort();
		const run = jest.fn();
		await expect(start(run, controller)).resolves.toEqual({ cancelled: true, usage: { tokens: 0, costMicros: 0, unknownCalls: 0 } });
		expect(run).not.toHaveBeenCalled();
		expect(await missing(dir)).toBe(true);
	});

	it('never falls back to the files of the user when no copy can be made', async () => {
		await fs.writeFile(path.join(root, 'large.bin'), '');
		await fs.truncate(path.join(root, 'large.bin'), 201 * 1024 * 1024);
		const run = jest.fn();
		await expect(start(run)).resolves.toMatchObject({ error: expect.any(String), usage: { tokens: 0 } });
		expect(run).not.toHaveBeenCalled();
	});
});
