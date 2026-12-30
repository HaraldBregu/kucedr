import fs, { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Workspace } from '../../../../src/main/workspaces/types';

const MARKER = 'PLAINTEXT-MARKER';
const CASE = '11111111-1111-4111-8111-111111111111';
const BOT = '22222222-2222-4222-8222-222222222222';
const SESSION = '33333333-3333-4333-8333-333333333333';

interface App {
	MAGIC: Buffer;
	setVault(next: boolean): unknown;
	resumeVault(): void;
	createMemory(workspace: Workspace): { read(): Promise<string> };
	writeMemoryFile(file: string, markdown: string): Promise<void>;
	memoryPath(workspace: Workspace): string;
	sessionMemoryPath(workspace: Workspace, sessionId: string): string;
	snapshotMarkdown(sessionId: string, messages: Array<{ role: 'user'; content: string }>, now: Date): string;
	scanSources(root: string): Promise<unknown[]>;
	botMemory(workspace: Workspace, botId: string): Workspace;
	botNotes(bot: { id: string; workspace?: string }): string;
	resolveWorkspace(id: string): Workspace;
	logCase(kind: string, fields: Record<string, unknown>, workspace: Workspace): void;
	readCaseLog(workspace: Workspace): Record<string, unknown>[];
	checkChain(entries: readonly Record<string, unknown>[]): { ok: boolean };
	caseLogFile(workspace: Workspace): string | undefined;
}

let temporary: string;
let data: string;
let previousDataRoot: string | undefined;

// One start of the app: the vault's state is read from settings/vault.json when its module loads.
function start(): App {
	let app: App | undefined;
	jest.isolateModules(() => {
		app = {
			...require('../../../../src/main/vault/magic'),
			...require('../../../../src/main/vault/state'),
			...require('../../../../src/main/memory/index'),
			...require('../../../../src/main/memory/file'),
			...require('../../../../src/main/memory/session_path'),
			...require('../../../../src/main/memory/snapshot'),
			...require('../../../../src/main/memory/sources'),
			...require('../../../../src/main/bots/memory'),
			...require('../../../../src/main/bots/notes'),
			...require('../../../../src/main/workspaces/resolve'),
			...require('../../../../src/main/case/log'),
		};
	});
	if (!app) throw new Error('Failed to load the app modules.');
	return app;
}

// Shared memory, a bot's memory, a sealed case's memory and the memory of a bot in that case.
function places(app: App): Workspace[] {
	const shared = app.resolveWorkspace('default');
	const sealed = app.resolveWorkspace(CASE);
	return [shared, app.botMemory(shared, BOT), sealed, app.botMemory(sealed, BOT)];
}

const managed = (app: App): string[] =>
	places(app).flatMap((place) => [app.memoryPath(place), app.sessionMemoryPath(place, SESSION)]);

const logFile = (app: App): string => app.caseLogFile(app.resolveWorkspace(CASE)) as string;

// Files in the same folders that the vault does not manage: a bot's notes folder, which the coding
// agents' own programs read, the case's Library and knowledge index, and the workspace's documents.
function unmanaged(app: App): string[] {
	const sealed = app.resolveWorkspace(CASE);
	return [
		path.join(app.botNotes({ id: BOT }), 'MEMORY.md'),
		path.join(app.botNotes({ id: BOT }), 'sessions.md'),
		path.join(app.botNotes({ id: BOT, workspace: CASE }), 'MEMORY.md'),
		path.join(sealed.library, 'report.md'),
		path.join(sealed.rag, 'index.json'),
		path.join(sealed.files, 'document.md'),
	];
}

const facts = (index: number): string => `# Memory\n\n- ${MARKER} fact ${index}\n`;

const chat = (app: App, index: number): string =>
	app.snapshotMarkdown(SESSION, [{ role: 'user', content: `${MARKER} chat ${index}` }], new Date('2026-12-01T12:00:00.000Z'));

// Writes every note through the calls the app writes them with, under the vault's current state.
async function seed(app: App): Promise<void> {
	for (const [index, place] of places(app).entries()) {
		await app.writeMemoryFile(app.memoryPath(place), facts(index));
		await app.writeMemoryFile(app.sessionMemoryPath(place, SESSION), chat(app, index));
	}
	const sealed = app.resolveWorkspace(CASE);
	app.logCase('note', { text: `${MARKER} first` }, sealed);
	app.logCase('note', { text: `${MARKER} second` }, sealed);
	for (const file of unmanaged(app)) {
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, `${MARKER} ${path.basename(file)}\n`);
	}
}

// What the app itself reads back from every place.
async function read(app: App): Promise<unknown> {
	return {
		memory: await Promise.all(places(app).map((place) => app.createMemory(place).read())),
		sessions: await Promise.all(places(app).map((place) => app.scanSources(place.memory))),
		log: app.readCaseLog(app.resolveWorkspace(CASE)),
	};
}

const snapshot = (files: string[]): Array<{ content: string; modified: number }> =>
	files.map((file) => ({ content: readFileSync(file, 'latin1'), modified: statSync(file).mtime.getTime() }));

const isSealed = (app: App, file: string): boolean =>
	readFileSync(file).subarray(0, app.MAGIC.length).equals(app.MAGIC);

const left = (app: App): string[] =>
	managed(app)
		.filter((file) => !isSealed(app, file) || readFileSync(file, 'latin1').includes(MARKER))
		.map((file) => path.relative(data, file));

const logLines = (app: App): string[] => readFileSync(logFile(app), 'utf8').split('\n').filter(Boolean);

const vaultFile = (): Record<string, unknown> =>
	JSON.parse(readFileSync(path.join(data, 'settings', 'vault.json'), 'utf8'));

beforeEach(() => {
	temporary = mkdtempSync(path.join(os.tmpdir(), 'kucedr-vault-convert-'));
	data = path.join(temporary, 'data');
	previousDataRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	mkdirSync(path.join(data, 'settings'), { recursive: true });
	writeFileSync(
		path.join(data, 'settings', 'workspaces.json'),
		JSON.stringify({
			workspaces: [{ id: CASE, name: 'Case', folder: path.join(temporary, 'case'), sealed: true }],
		})
	);
});

afterEach(() => {
	jest.restoreAllMocks();
	rmSync(temporary, { recursive: true, force: true });
	if (previousDataRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previousDataRoot;
});

test('turning encryption on seals shared, bot and sealed-case memory and the case log', async () => {
	const app = start();
	await seed(app);
	const before = await read(app);
	const others = snapshot(unmanaged(app));

	app.setVault(true);

	expect(left(app)).toEqual([]);
	expect(logLines(app)).toHaveLength(2);
	for (const line of logLines(app)) expect(line).toMatch(/^v1:[A-Za-z0-9+/=]+$/);
	expect(await read(app)).toEqual(before);
	expect(app.checkChain(app.readCaseLog(app.resolveWorkspace(CASE)))).toEqual({ ok: true });
	expect(snapshot(unmanaged(app))).toEqual(others);
});

test('turning encryption off opens them again with the content that was written', async () => {
	const app = start();
	app.setVault(true);
	await seed(app);
	expect(left(app)).toEqual([]);
	const before = await read(app);
	const others = snapshot(unmanaged(app));

	app.setVault(false);

	expect(managed(app).map((file) => readFileSync(file, 'utf8'))).toEqual(
		places(app).flatMap((_place, index) => [facts(index), chat(app, index)])
	);
	expect(logLines(app).map((line) => JSON.parse(line))).toEqual(app.readCaseLog(app.resolveWorkspace(CASE)));
	expect(await read(app)).toEqual(before);
	const files = snapshot([...managed(app), logFile(app)]);

	app.setVault(true);
	app.setVault(false);

	expect(snapshot([...managed(app), logFile(app)])).toEqual(files);
	expect(await read(app)).toEqual(before);
	expect(snapshot(unmanaged(app))).toEqual(others);
});

test('covers what was set aside or left over beside the stores, and the kept copies of web pages', () => {
	const app = start();
	const bot = path.join(data, 'memory', 'bots', BOT);
	const covered = [
		path.join(data, 'browser', 'history.json.damaged-2026-12-30T10-00-00-000Z'),
		path.join(data, 'browser', CASE, 'passwords.json.4711.tmp'),
		path.join(data, 'browser', CASE, 'forms.json.bak'),
		path.join(data, 'coder', 'sessions', 'activity.json.corrupt'),
		path.join(data, 'task-pages', `${SESSION}.json`),
		path.join(bot, 'pages', `${SESSION}.json`),
		path.join(bot, 'earlier-1767085200000', 'MEMORY.md'),
		path.join(bot, 'earlier-1767085200000', 'pages', `${SESSION}.json`),
	];
	const plain = [path.join(bot, 'earlier-1767085200000', 'notes', 'MEMORY.md'), path.join(data, 'browser', 'downloads.txt')];
	for (const file of [...covered, ...plain]) {
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, MARKER);
	}
	app.setVault(true);
	expect(covered.filter((file) => !isSealed(app, file) || readFileSync(file, 'latin1').includes(MARKER))).toEqual([]);
	expect(plain.map((file) => readFileSync(file, 'utf8'))).toEqual([MARKER, MARKER]);
	app.setVault(false);
	for (const file of [...covered, ...plain]) expect(readFileSync(file, 'utf8')).toBe(MARKER);
});

test('with encryption already on, files left plain are still read and the next conversion seals them', async () => {
	const off = start();
	await seed(off);
	const before = await read(off);
	const others = snapshot(unmanaged(off));
	// The state of an install that turned encryption on before the conversion covered these places.
	off.setVault(true);
	const plain = start();
	for (const [index, place] of places(plain).entries()) {
		writeFileSync(plain.memoryPath(place), facts(index));
		writeFileSync(plain.sessionMemoryPath(place, SESSION), chat(plain, index));
	}
	const entries = plain.readCaseLog(plain.resolveWorkspace(CASE));
	writeFileSync(logFile(plain), entries.map((entry) => `${JSON.stringify(entry)}\n`).join(''));

	const app = start();
	expect(await read(app)).toEqual(before);
	// A start with no conversion pending leaves them as they are.
	app.resumeVault();
	expect(managed(app).some((file) => isSealed(app, file))).toBe(false);
	// The app seals a file when it next writes it.
	await app.writeMemoryFile(managed(app)[2], facts(1));
	expect(managed(app).filter((file) => isSealed(app, file))).toEqual([managed(app)[2]]);
	// The pending mark makes the next start run the conversion a restore also runs.
	writeFileSync(path.join(data, 'settings', 'vault.json'), JSON.stringify({ ...vaultFile(), pending: true }));
	const repaired = start();
	repaired.resumeVault();

	expect(vaultFile().pending).toBeUndefined();
	expect(left(repaired)).toEqual([]);
	for (const line of logLines(repaired)) expect(line).toMatch(/^v1:/);
	expect(await read(repaired)).toEqual(before);
	expect(snapshot(unmanaged(repaired))).toEqual(others);
});

test('a conversion stopped partway leaves every file whole and finishes at the next start', async () => {
	const first = start();
	await seed(first);
	const before = await read(first);
	const files = snapshot(managed(first));
	const others = snapshot(unmanaged(first));
	const rename = fs.renameSync;
	let renamed = 0;
	jest.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
		if (path.basename(String(to)) !== 'vault.json' && ++renamed >= 4) throw new Error('Interrupted.');
		rename(from, to);
	});

	expect(() => first.setVault(true)).toThrow('Interrupted.');
	jest.restoreAllMocks();

	expect(vaultFile()).toMatchObject({ enabled: true, pending: true });
	const next = start();
	const sealed = managed(next).filter((file) => isSealed(next, file));
	expect(sealed).toHaveLength(3);
	for (const [index, file] of managed(next).entries())
		if (!sealed.includes(file)) expect(snapshot([file])).toEqual([files[index]]);
	expect(await read(next)).toEqual(before);

	next.resumeVault();

	expect(vaultFile().pending).toBeUndefined();
	expect(left(next)).toEqual([]);
	for (const line of logLines(next)) expect(line).toMatch(/^v1:/);
	expect(await read(next)).toEqual(before);
	expect(snapshot(unmanaged(next))).toEqual(others);
});
