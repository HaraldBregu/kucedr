import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-data-export-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import { readRagManifest, writeRagManifest } from '../../../../src/main/agent/knowledge/rag/rag_manifest';
import { getRagConfiguration } from '../../../../src/main/agent/knowledge/rag/rag_store';
import { ragVectorStore } from '../../../../src/main/agent/knowledge/rag/vector';
import { TASKS_STORE_MARKER } from '../../../../src/main/agent/agent_profile_tasks_storage';
import { DataController } from '../../../../src/main/data/data_controller';
import { memoryPath } from '../../../../src/main/memory/path';
import { botMemory } from '../../../../src/main/bots/memory';
import { seal } from '../../../../src/main/vault/seal';
import { sealLine } from '../../../../src/main/vault/seal_line';
import { setVault } from '../../../../src/main/vault/state';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const CASE = '22222222-2222-4222-8222-222222222222';
const PROJECT_BOT = '33333333-3333-4333-8333-333333333333';
const CASE_BOT = '44444444-4444-4444-8444-444444444444';
const sessions: Record<string, string> = {
	default: 'aaaaaaaa-1111-4111-8111-111111111111',
	[PROJECT]: 'bbbbbbbb-1111-4111-8111-111111111111',
	[CASE]: 'cccccccc-1111-4111-8111-111111111111',
};
const target = path.join(root, 'out', 'export.json');

const put = (file: string, content: string | Buffer): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, content);
};
const controller = (workspace = 'default'): DataController =>
	new DataController({
		config: { workspace: resolveWorkspace(workspace) } as never,
		listSessions: () => [{ id: sessions[currentWorkspace().id], title: 'Chat', createdAtMs: 1 }],
		deleteSession: jest.fn(),
	});
const exported = (): Record<string, string> =>
	Object.fromEntries(
		(JSON.parse(readFileSync(target, 'utf8')).files as { path: string; data: string }[]).map((file) => [
			file.path,
			Buffer.from(file.data, 'base64').toString('utf8'),
		])
	);

beforeEach(() => {
	for (const entry of ['sessions', 'elsewhere', 'out', 'settings/tasks.json']) rmSync(path.join(root, entry), { recursive: true, force: true });
	put(
		path.join(root, 'settings', 'workspaces.json'),
		JSON.stringify({
			workspaces: [
				{ id: PROJECT, name: 'Project', folder: path.join(root, 'project') },
				{ id: CASE, name: 'Divorce', folder: path.join(root, 'divorce'), sealed: true, image: 'case-picture.png' },
			],
		})
	);
	put(
		path.join(root, 'settings', 'bots.json'),
		JSON.stringify({
			bots: [
				{ id: PROJECT_BOT, name: 'Writer', workspace: PROJECT },
				{ id: CASE_BOT, name: 'Lawyer', workspace: CASE },
			],
		})
	);
	put(path.join(root, 'settings', 'images', 'case-picture.png'), 'picture of the case');
	put(path.join(root, 'settings', `notes-${CASE}.json`), '{"text":"the case"}');
	put(path.join(root, 'settings', `notes-${CASE_BOT}.json`), '{}');
	put(path.join(root, 'settings', 'activity.jsonl'), `{"id":"1","text":"open"}\n{"id":"2","workspace":"${CASE}","text":"the case"}\n`);
	for (const name of ['vault.json', 'mask.json', 'lock.json', 'picked-files.json', 'worktrees.json'])
		put(path.join(root, 'settings', name), `private ${name}`);
	put(path.join(root, 'providers', 'settings.json'), '{"models":[]}');
	for (const [id, session] of Object.entries(sessions))
		put(path.join(root, 'sessions', session, 'messages.json'), JSON.stringify([{ role: 'user', content: `chat in ${id}` }]));
	put(memoryPath(resolveWorkspace('default')), 'I like tea');
	put(memoryPath(resolveWorkspace(CASE)), 'The other side has a lawyer');
	put(memoryPath(botMemory(resolveWorkspace(PROJECT), PROJECT_BOT)), 'Writes short texts');
	put(path.join(botMemory(resolveWorkspace(PROJECT), PROJECT_BOT).memory, 'notes', 'style.md'), 'No long words');
	put(memoryPath(botMemory(resolveWorkspace(CASE), CASE_BOT)), 'Knows the file number');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('exports every workspace and tells nothing about a sealed case', async () => {
	const result = await controller().exportAll(target);
	const files = exported();

	expect(files).toMatchObject({
		[`sessions/${sessions.default}/messages.json`]: expect.stringContaining('chat in default'),
		[`sessions/${sessions[PROJECT]}/messages.json`]: expect.stringContaining('chat in'),
		'memory/MEMORY.md': 'I like tea',
		[`memory/bots/${PROJECT_BOT}/MEMORY.md`]: 'Writes short texts',
		[`memory/bots/${PROJECT_BOT}/notes/style.md`]: 'No long words',
		'providers/settings.json': '{"models":[]}',
	});
	expect(files['settings/activity.jsonl']).toBe('{"id":"1","text":"open"}\n');
	expect(JSON.parse(files['settings/workspaces.json']).workspaces).toEqual([expect.objectContaining({ id: PROJECT })]);
	expect(JSON.parse(files['settings/bots.json']).bots).toEqual([expect.objectContaining({ id: PROJECT_BOT })]);
	const everything = JSON.stringify(files);
	for (const secret of [CASE, CASE_BOT, sessions[CASE], 'Divorce', 'Lawyer', 'picture of the case', 'the case', 'lawyer', 'file number'])
		expect(everything).not.toContain(secret);
	expect(result).toMatchObject({ filePath: target, files: Object.keys(files).length });
	expect(result.bytes).toBe(Object.values(files).reduce((sum, content) => sum + Buffer.byteLength(content), 0));
});

it('exports the sealed case that is open, under its own name', async () => {
	await controller(CASE).exportAll(target);
	const files = exported();

	expect(files[`memory/${CASE}/MEMORY.md`]).toBe('The other side has a lawyer');
	expect(files[`memory/${CASE}/bots/${CASE_BOT}/MEMORY.md`]).toBe('Knows the file number');
	expect(files['memory/MEMORY.md']).toBe('I like tea');
	expect(files[`sessions/${sessions[CASE]}/messages.json`]).toContain('chat in');
});

it('leaves the key of the encryption, the app lock, the hidden words and the folders of chats not sent yet out', async () => {
	await controller().exportAll(target);

	const files = exported();
	expect(Object.keys(files).filter((name) => /vault|mask|lock|picked-files|worktrees/.test(name))).toEqual([]);
	expect(JSON.stringify(files)).not.toContain('private ');
});

it('exports encrypted chats in a form that can be read', async () => {
	setVault(true);
	const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	try {
		const directory = path.join(root, 'sessions', sessions.default);
		put(path.join(directory, 'messages.json'), seal('[{"role":"user","content":"a sealed chat"}]'));
		const cut = sealLine('{"step":3}').slice(0, -8);
		put(path.join(directory, 'run.jsonl'), `${sealLine('{"step":1}')}\n{"step":2}\n${cut}\n`);

		put(path.join(root, 'settings', 'tasks.json'), `${TASKS_STORE_MARKER}${seal('{"schedules":[]}').toString('base64')}`);

		await controller().exportAll(target);

		const files = exported();
		expect(files['settings/tasks.json']).toBe('{"schedules":[]}');
		expect(files[`sessions/${sessions.default}/messages.json`]).toBe('[{"role":"user","content":"a sealed chat"}]');
		expect(files[`sessions/${sessions.default}/run.jsonl`]).toBe(`{"step":1}\n{"step":2}\n${cut}\n`);
	} finally {
		setVault(false);
		warn.mockRestore();
	}
});

it('exports and deletes chats with an encrypted file that cannot be opened, and gives that file as it is', async () => {
	setVault(true);
	try {
		const directory = path.join(root, 'sessions', sessions.default);
		const damaged = seal('[{"role":"user","content":"a sealed chat"}]').subarray(0, -4);
		put(path.join(directory, 'messages.json'), damaged);
		put(path.join(directory, 'run.jsonl'), sealLine('{"step":1}'));
		await controller().exportAll(target);
		const files = JSON.parse(readFileSync(target, 'utf8')).files as { path: string; data: string }[];
		expect(files.find((file) => file.path.endsWith('messages.json') && file.path.includes(sessions.default))!.data).toBe(damaged.toString('base64'));
		expect(exported()[`sessions/${sessions.default}/run.jsonl`]).toBe('{"step":1}');

		const deleteSession = jest.fn(async () => undefined);
		const agent = new DataController({
			config: { workspace: resolveWorkspace('default') } as never,
			listSessions: () => [{ id: sessions.default, title: 'Chat', createdAtMs: 1 }],
			deleteSession,
		});
		const scope = { kind: 'sessions' as const, sessionIds: [sessions.default] };
		await agent.purge(scope, (await agent.previewPurge(scope)).confirmationId);
		expect(deleteSession).toHaveBeenCalledWith(sessions.default);
	} finally {
		setVault(false);
	}
});

it('writes no memory it cannot open over an earlier export', async () => {
	setVault(true);
	try {
		put(memoryPath(resolveWorkspace('default')), seal('I like tea').subarray(0, -4));
		put(target, 'the last export');
		await expect(controller().export({ kind: 'memory' }, target)).rejects.toThrow();
		expect(readFileSync(target, 'utf8')).toBe('the last export');
	} finally {
		setVault(false);
	}
});

it('does not follow a link out of the data folder and keeps the export that was there', async () => {
	put(target, 'the last export');
	put(path.join(root, 'elsewhere', 'secret.txt'), 'outside');
	symlinkSync(path.join(root, 'elsewhere'), path.join(root, 'sessions', sessions.default, 'link'), 'junction');

	await expect(controller().exportAll(target)).rejects.toThrow('link');

	expect(readFileSync(target, 'utf8')).toBe('the last export');
	expect(readdirSync(path.dirname(target))).toEqual(['export.json']);
});

it('leaves no half export when the file cannot be written', async () => {
	mkdirSync(target, { recursive: true });

	await expect(controller().exportAll(target)).rejects.toThrow();

	expect(readdirSync(path.dirname(target))).toEqual(['export.json']);
	expect(statSync(target).isDirectory()).toBe(true);
});

it('deletes nothing with a confirmation that is old or was given for other chats', async () => {
	jest.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
	try {
		const deleteSession = jest.fn(async () => undefined);
		const agent = new DataController({
			config: { workspace: resolveWorkspace('default') } as never,
			listSessions: () => [{ id: sessions.default, title: 'Chat', createdAtMs: 1 }, { id: sessions[PROJECT], title: 'Chat', createdAtMs: 1 }],
			deleteSession,
		});
		const scope = { kind: 'sessions' as const, sessionIds: [sessions.default] };
		const both = { kind: 'sessions' as const, sessionIds: [sessions.default, sessions[PROJECT]] };

		await expect(agent.purge(both, (await agent.previewPurge(scope)).confirmationId)).rejects.toThrow('confirmation');
		const late = await agent.previewPurge(scope);
		jest.setSystemTime(new Date('2026-01-01T10:05:00Z'));
		await expect(agent.purge(scope, late.confirmationId)).rejects.toThrow('confirmation');
		await expect(agent.purge(scope, 'made up')).rejects.toThrow('confirmation');
		expect(deleteSession).not.toHaveBeenCalled();

		const preview = await agent.previewPurge(both);
		expect(preview.files).toBe(2);
		await agent.purge(both, preview.confirmationId);
		expect(deleteSession.mock.calls).toEqual([[sessions.default], [sessions[PROJECT]]]);
	} finally {
		jest.useRealTimers();
	}
});

it('exports only chats that are there', async () => {
	await expect(
		controller().export({ kind: 'sessions', sessionIds: [sessions[CASE]] }, target)
	).rejects.toThrow('not found');
	await expect(
		controller().export({ kind: 'rag', mode: 'remote_all_namespaces', indexName: 'knowledge' }, target)
	).rejects.toThrow('Remote');
});

it('exports the text of the knowledge index, and removes the index from this computer once confirmed', async () => {
	const index = { indexName: getRagConfiguration().indexName, generation: `kucedr-${PROJECT}`, providerId: 'openai', modelId: 'embedding', dimensions: 2, completedAt: '2026-08-08T00:00:00.000Z' };
	const store = ragVectorStore();
	store.publish({
		...index,
		records: [{ id: 'guide#0', sourceId: 'guide', sourceFingerprint: 'f', path: 'guide.md', chunkIndex: 0, lineStart: 1, lineEnd: 1, text: 'How to brew tea', checksum: 'c', indexedAt: index.completedAt, vector: [1, 0] }],
	});
	writeRagManifest({ ...index, activeNamespace: index.generation });
	const agent = controller();
	const scope = { kind: 'rag' as const, mode: 'local_index' as const, indexName: index.indexName };
	const active = { ...scope, mode: 'local_namespace' as const, generation: `kucedr-${CASE}` };

	await agent.exportAll(target);
	expect(exported()['knowledge/index.json']).toContain('How to brew tea');
	expect(exported()['knowledge/index.json']).not.toContain('vector');

	await agent.purge(active, (await agent.previewPurge(active)).confirmationId);
	expect(store.getIndex(index.indexName)).toBeDefined();
	const preview = await agent.previewPurge(scope);
	expect(preview.files).toBe(1);
	await agent.purge(scope, preview.confirmationId);
	expect(store.getIndex(index.indexName)).toBeUndefined();
	expect(readRagManifest(index.indexName)).toBeUndefined();
	store.close();
});
