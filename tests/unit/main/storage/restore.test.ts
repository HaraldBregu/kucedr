import { execFile } from 'node:child_process';
import { createCipheriv, randomBytes } from 'node:crypto';
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fakeS3, type StoredObject } from '../../../mocks/s3';

jest.setTimeout(120_000);

const script = path.resolve(
	__dirname,
	'../../../../resources/plugins/bootstrap/scripts/backup-s3/src/index.mjs'
);
const driver = path.resolve(__dirname, '../../../fixtures/backup.mjs');

type Reply = {
	result?: {
		uploaded?: string[];
		downloaded?: string[];
		deleted?: string[];
		skipped?: string[];
		unchanged?: number;
		failed: { path: string; error: string }[];
	};
	error?: string;
};

const objects = new Map<string, StoredObject>();
const modes = new Map<string, string>();
let home: string;
let notes: string;
let data: string;
let server: Server;
let endpoint: string;

const run = async (
	operation: 'backup' | 'restore',
	passphrase?: string,
	message: Record<string, unknown> = {}
): Promise<Reply> => {
	const { stdout } = await promisify(execFile)(process.execPath, [
		driver,
		script,
		JSON.stringify({
			operation,
			provider: {
				endpoint,
				region: 'us-east-1',
				bucket: 'bucket',
				forcePathStyle: true,
				accessKeyId: 'key',
				secretAccessKey: 'secret',
				passphrase,
			},
			roots: [{ path: notes, prefix: 'notes/', prune: true }],
			protectedRoot: data,
			...message,
		}),
	]);
	return JSON.parse(stdout);
};
const write = (file: string, content: string | Buffer): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, content);
};
const store = (key: string, body: string): void => {
	objects.set(key, { body: Buffer.from(body), modified: new Date() });
};
const files = (folder: string): string[] =>
	existsSync(folder)
		? readdirSync(folder, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
				.sort()
		: [];

beforeAll(async () => {
	const storage = fakeS3(objects);
	server = createServer((request, response) => {
		const key = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
			.split('/')
			.slice(2)
			.join('/');
		const mode = request.headers['x-amz-meta-mode'];
		if (request.method === 'PUT' && typeof mode === 'string') modes.set(key, mode);
		if (request.method === 'GET' && modes.has(key)) response.setHeader('x-amz-meta-mode', modes.get(key) ?? '');
		storage.emit('request', request, response);
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => {
	objects.clear();
	modes.clear();
	home = mkdtempSync(path.join(tmpdir(), 'kucedr-restore-'));
	notes = path.join(home, 'notes');
	data = path.join(home, 'data');
	write(path.join(notes, 'plan.md'), 'the plan');
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

afterAll(async () => {
	await new Promise((resolve) => server.close(resolve));
});

it('passes over stored files that are not encrypted while a passphrase is set, and names them', async () => {
	expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
	store('notes/planted.md', 'written by someone with access to the bucket');
	write(path.join(notes, 'planted.md'), 'mine');
	rmSync(path.join(notes, 'plan.md'));

	const { result } = await run('restore', 'correct horse');

	expect(result?.downloaded).toEqual(['notes/plan.md']);
	expect(result?.failed).toEqual([
		{ path: 'notes/planted.md', error: expect.stringContaining('This file is not encrypted') },
	]);
	expect(readFileSync(path.join(notes, 'planted.md'), 'utf8')).toBe('mine');
	expect(files(notes)).toEqual(['plan.md', 'planted.md']);
});

it('restores a backup made without a passphrase when none is set', async () => {
	expect((await run('backup')).result?.failed).toEqual([]);
	expect(objects.get('notes/plan.md')?.body.toString()).toBe('the plan');
	rmSync(notes, { recursive: true });

	expect((await run('restore')).result).toEqual(
		expect.objectContaining({ downloaded: ['notes/plan.md'], failed: [] })
	);
	expect(readFileSync(path.join(notes, 'plan.md'), 'utf8')).toBe('the plan');
});

it('stops the restore of an encrypted backup when no passphrase is set', async () => {
	expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
	write(path.join(notes, 'plan.md'), 'newer');

	const restore = await run('restore');

	expect(restore.error).toContain('Add the backup passphrase');
	expect(readFileSync(path.join(notes, 'plan.md'), 'utf8')).toBe('newer');
	expect(files(notes)).toEqual(['plan.md']);
});

it('restores the unencrypted files of a mixed bucket once the passphrase is removed', async () => {
	expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
	store('notes/old.md', 'from before the passphrase');

	const { result } = await run('restore');

	expect(result?.downloaded).toEqual(['notes/old.md']);
	expect(result?.failed).toEqual([{ path: 'notes/plan.md', error: expect.stringContaining('encrypted') }]);
	expect(readFileSync(path.join(notes, 'old.md'), 'utf8')).toBe('from before the passphrase');
});

it('goes on past a file of an earlier passphrase and says why it was left out', async () => {
	expect((await run('backup', 'first passphrase')).result?.failed).toEqual([]);
	const earlier = objects.get('notes/plan.md') as StoredObject;
	write(path.join(notes, 'today.md'), 'today');
	expect((await run('backup', 'second passphrase')).result?.failed).toEqual([]);
	objects.set('notes/plan.md', earlier);
	rmSync(notes, { recursive: true });

	const { result } = await run('restore', 'second passphrase');

	expect(result?.downloaded).toEqual(['notes/today.md']);
	expect(result?.failed).toEqual([{ path: 'notes/plan.md', error: expect.stringContaining('earlier passphrase') }]);
	expect(files(notes)).toEqual(['today.md']);
});

it('refuses an encrypted file that was stored under another name', async () => {
	write(path.join(notes, 'other.md'), 'other');
	expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
	objects.set('notes/plan.md', objects.get('notes/other.md') as StoredObject);
	rmSync(notes, { recursive: true });

	const { result } = await run('restore', 'correct horse');

	expect(result?.downloaded).toEqual(['notes/other.md']);
	expect(files(notes)).toEqual(['other.md']);
});

it('refuses stored names that lead out of the folder', async () => {
	store('notes/../outside.txt', 'escaped');
	store('notes/plan.md', 'stored');

	const { result } = await run('restore');

	expect(result?.downloaded).toEqual(['notes/plan.md']);
	expect(result?.failed).toEqual([{ path: 'notes/../outside.txt', error: expect.stringContaining('Unsafe') }]);
	expect(existsSync(path.join(home, 'outside.txt'))).toBe(false);
});

it('leaves keys, sign-ins and settings of Kucedr out of a backup and a restore', async () => {
	write(path.join(data, 'settings', 'vault.json'), 'the key');
	write(path.join(data, 'providers', 'openai.json'), 'the provider key');
	write(path.join(data, 'coder', 'codex', 'auth.json'), 'the sign-in');
	write(path.join(data, 'memory', 'MEMORY.md'), 'facts');
	const roots = [{ path: data, prefix: 'data/', prune: true }];

	expect((await run('backup', undefined, { roots })).result?.failed).toEqual([]);
	expect([...objects.keys()]).toEqual(['data/memory/MEMORY.md']);

	store('data/settings/vault.json', 'planted');
	store('data/coder/codex/auth.json', 'planted');
	const { result } = await run('restore', undefined, { roots });

	expect(result?.skipped?.sort()).toEqual(['data/coder/codex/auth.json', 'data/settings/vault.json']);
	expect(readFileSync(path.join(data, 'settings', 'vault.json'), 'utf8')).toBe('the key');
	expect(readFileSync(path.join(data, 'coder', 'codex', 'auth.json'), 'utf8')).toBe('the sign-in');
});

it('leaves the settings files that can hold keys out of a backup and a restore, with their copies', async () => {
	const closed = ['mcp/settings.json', 'mcp/settings.json.corrupt', 'mcp/tools.json', 'plugins/settings.json', 'plugins/settings.json.tmp-1', 'coder/settings.json'];
	const kept = ['coder/projects.json', 'mcp/servers/mine/index.js', 'plugins/mine/settings.json'];
	for (const file of [...closed, ...kept]) write(path.join(data, file), 'mine');
	const roots = [{ path: data, prefix: 'data/', prune: true }];
	store('data/mcp/settings.json', 'stored by an earlier version');

	expect((await run('backup', undefined, { roots })).result?.failed).toEqual([]);
	expect([...objects.keys()].sort()).toEqual(kept.map((file) => `data/${file}`));

	for (const file of closed) store(`data/${file}`, 'planted');
	const { result } = await run('restore', undefined, { roots });

	expect(result?.skipped?.sort()).toEqual(closed.map((file) => `data/${file}`).sort());
	for (const file of closed) expect(readFileSync(path.join(data, file), 'utf8')).toBe('mine');
});

it('writes restored plugins, connectors and skills into the held folder and nowhere else', async () => {
	write(path.join(data, 'plugins', 'mine', 'index.js'), 'installed');
	write(path.join(data, 'memory', 'MEMORY.md'), 'facts');
	store('data/plugins/mine/index.js', 'restored code');
	store('data/skills/new/SKILL.md', 'restored skill');
	store('data/memory/MEMORY.md', 'restored facts');
	const held = { path: path.join(home, 'held'), folders: ['plugins', 'mcp', 'skills'] };

	const { result } = await run('restore', undefined, { roots: [{ path: data, prefix: 'data/' }], held });

	expect(result?.failed).toEqual([]);
	expect(files(held.path)).toEqual(['plugins/mine/index.js', 'skills/new/SKILL.md']);
	expect(readFileSync(path.join(data, 'plugins', 'mine', 'index.js'), 'utf8')).toBe('installed');
	expect(existsSync(path.join(data, 'skills'))).toBe(false);
	expect(readFileSync(path.join(data, 'memory', 'MEMORY.md'), 'utf8')).toBe('restored facts');
});

it('uploads files sealed on this computer in a form another one can read', async () => {
	const key = randomBytes(32);
	const seal = (content: string): Buffer => {
		const iv = randomBytes(12);
		const cipher = createCipheriv('aes-256-gcm', key, iv);
		const body = Buffer.concat([cipher.update(content), cipher.final()]);
		return Buffer.concat([Buffer.from('\0kvault1', 'latin1'), iv, cipher.getAuthTag(), body]);
	};
	const line = '{"line":"é"}';
	write(path.join(notes, 'chat.json'), seal('{"chat":true}'));
	write(path.join(notes, 'run.jsonl'), `v1:${seal(line).toString('base64')}\n${line}\n`);
	const vault = { vaultKey: key.toString('base64') };
	expect((await run('backup', 'correct horse', vault)).result?.failed).toEqual([]);

	expect((await run('backup', 'correct horse', vault)).result).toEqual(
		expect.objectContaining({ uploaded: [path.join(notes, 'run.jsonl')], unchanged: 2 })
	);
	rmSync(notes, { recursive: true });
	expect((await run('restore', 'correct horse')).result?.failed).toEqual([]);

	expect(readFileSync(path.join(notes, 'chat.json'), 'utf8')).toBe('{"chat":true}');
	expect(readFileSync(path.join(notes, 'run.jsonl'), 'utf8')).toBe(`${line}\n${line}\n`);
});

if (process.platform !== 'win32') {
	it('gives restored files the permissions they had', async () => {
		write(path.join(notes, 'run.sh'), '#!/bin/sh\n');
		chmodSync(path.join(notes, 'run.sh'), 0o750);
		expect((await run('backup', 'correct horse')).result?.failed).toEqual([]);
		rmSync(notes, { recursive: true });

		expect((await run('restore', 'correct horse')).result?.failed).toEqual([]);

		expect(statSync(path.join(notes, 'run.sh')).mode & 0o777).toBe(0o750);
	});

	it('lets nobody else write to a restored file, whatever the bucket says', async () => {
		expect((await run('backup')).result?.failed).toEqual([]);
		modes.set('notes/plan.md', '777');

		expect((await run('restore')).result?.failed).toEqual([]);

		expect(statSync(path.join(notes, 'plan.md')).mode & 0o777).toBe(0o755);
	});
}

if (process.platform !== 'win32' && process.getuid?.() !== 0) {
	it('backs up past a folder that cannot be read, names it and deletes nothing', async () => {
		write(path.join(notes, 'closed', 'secret.md'), 'secret');
		write(path.join(notes, 'gone.md'), 'gone soon');
		expect((await run('backup')).result?.failed).toEqual([]);
		rmSync(path.join(notes, 'gone.md'));
		write(path.join(notes, 'plan.md'), 'the new plan');
		chmodSync(path.join(notes, 'closed'), 0);

		const { result } = await run('backup').finally(() => chmodSync(path.join(notes, 'closed'), 0o700));

		expect(result?.uploaded).toEqual([path.join(notes, 'plan.md')]);
		expect(result?.failed).toEqual([
			{ path: path.join(notes, 'closed'), error: expect.stringContaining('EACCES') },
		]);
		expect(result?.deleted).toEqual([]);
		expect([...objects.keys()].sort()).toEqual(['notes/closed/secret.md', 'notes/gone.md', 'notes/plan.md']);
	});
}
