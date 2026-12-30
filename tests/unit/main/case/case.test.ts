import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exportBundle } from '../../../../src/main/case/bundle';
import { listCaptures } from '../../../../src/main/case/captures';
import { checkBundle } from '../../../../src/main/case/check';
import { caseLogFile, checkChain, entryHash, logCase, readCaseLog } from '../../../../src/main/case/log';
import { setTimestampService, timestampLog } from '../../../../src/main/case/timestamp';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import type { Workspace } from '../../../../src/main/workspaces/types';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const SHOP = '11111111-1111-4111-8111-111111111111';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
const sha256 = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');
let folder: string;
let sealed: Workspace;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-case-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	for (const name of ['shop', 'out']) mkdirSync(path.join(folder, name));
	writeWorkspaces([{ id: SHOP, name: 'Shop', folder: path.join(folder, 'shop'), sealed: true }]);
	sealed = resolveWorkspace(SHOP);
	mkdirSync(sealed.library, { recursive: true });
});

afterEach(() => {
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const capture = (file: string, fields: Record<string, unknown> = {}): void => {
	const data = `picture of ${file}`;
	const record = { id: file, time: '2026-12-30T10:00:00.000Z', kind: 'png', url: 'https://example.com', title: 'Page', route: 'direct', sha256: sha256(data), ...fields };
	writeFileSync(path.join(sealed.library, file), data);
	writeFileSync(path.join(sealed.library, `${file}.json`), JSON.stringify(record));
	logCase('capture', { file, url: record.url, route: record.route, sha256: record.sha256 }, sealed);
};
const answer = (body: (request: Buffer) => Buffer, status = 200): jest.SpyInstance =>
	jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => new Response(new Uint8Array(body(Buffer.from(init!.body as Uint8Array))), { status }));
const granted = (request: Buffer, code = 0): Buffer => Buffer.concat([Buffer.from([0x30, 0x03, 0x30, 0x03, 0x02, 0x01, code]), request]);

describe('the log of a sealed case', () => {
	it('chains every entry to the one before, so an edited, removed or moved one shows', () => {
		for (const text of ['one', 'two', 'three']) logCase('note', { text }, sealed);
		const entries = readCaseLog(sealed);
		expect(entries.map(({ seq, text }) => [seq, text])).toEqual([[1, 'one'], [2, 'two'], [3, 'three']]);
		expect(entries[1].prev).toBe(entries[0].hash);
		expect(checkChain(entries)).toEqual({ ok: true });
		expect(checkChain([entries[0], { ...entries[1], text: 'changed' }, entries[2]])).toEqual({ ok: false, brokenAt: 2 });
		const redone = { ...entries[1], text: 'changed' };
		expect(checkChain([entries[0], { ...redone, hash: entryHash(redone) }, entries[2]])).toEqual({ ok: false, brokenAt: 3 });
		expect(checkChain([entries[0], entries[2]])).toEqual({ ok: false, brokenAt: 2 });
		expect(checkChain([entries[1], entries[0]])).toEqual({ ok: false, brokenAt: 1 });
		if (process.platform !== 'win32') expect(statSync(caseLogFile(sealed)!).mode & 0o077).toBe(0);
	});

	it('goes on after a line cut short by a crash', () => {
		logCase('note', { text: 'one' }, sealed);
		appendFileSync(caseLogFile(sealed)!, '{"seq":2,"time":"20');
		expect(readCaseLog(sealed)).toHaveLength(1);
		logCase('note', { text: 'two' }, sealed);
		const entries = readCaseLog(sealed);
		expect(entries.map((entry) => entry.text)).toEqual(['one', 'two']);
		expect(checkChain(entries)).toEqual({ ok: true });
	});

	it('records what is done in the workspace at work, and nothing for one that is not sealed', () => {
		withinWorkspace(SHOP, () => logCase('tool', { name: 'read' }));
		withinWorkspace('default', () => logCase('tool', { name: 'write' }));
		logCase('tool', { name: 'bash' });
		expect(readCaseLog(sealed).map((entry) => entry.name)).toEqual(['read']);
		expect(readCaseLog(resolveWorkspace('default'))).toEqual([]);
	});

	it('refuses the work when it cannot write the log', () => {
		mkdirSync(caseLogFile(sealed)!, { recursive: true });
		expect(() => logCase('note', {}, sealed)).toThrow();
	});
});

describe('the captures of a case', () => {
	it('lists files with a record of their own, newest first, and follows no link', () => {
		capture('a.png');
		capture('b.png', { time: '2026-12-31T10:00:00.000Z' });
		writeFileSync(path.join(sealed.library, 'no-record.png'), '');
		writeFileSync(path.join(sealed.library, 'gone.png.json'), JSON.stringify({ id: 'gone', time: '2026' }));
		writeFileSync(path.join(sealed.library, 'bad.png'), '');
		writeFileSync(path.join(sealed.library, 'bad.png.json'), '{');
		if (process.platform !== 'win32') {
			writeFileSync(path.join(folder, 'secret'), 'secret');
			symlinkSync(path.join(folder, 'secret'), path.join(sealed.library, 'link.png'));
			writeFileSync(path.join(sealed.library, 'link.png.json'), JSON.stringify({ id: 'link', time: '2027' }));
		}
		expect(listCaptures(sealed).map((item) => item.file)).toEqual(['b.png', 'a.png']);
		expect(listCaptures(resolveWorkspace('default'))).toEqual([]);
	});
});

const edit = (directory: string, change: (manifest: { files: Record<string, string> }) => void): void => {
	const file = path.join(directory, 'manifest.json');
	const manifest = JSON.parse(readFileSync(file, 'utf8')) as { files: Record<string, string> };
	change(manifest);
	writeFileSync(file, JSON.stringify(manifest));
};

describe('the evidence bundle', () => {
	const make = (): string => {
		capture('a.png', { title: '=HYPERLINK("http://bad.example")', url: 'https://example.com/?a=1,2' });
		logCase('note', { text: 'done' }, sealed);
		return exportBundle(sealed, 'Shop: 1/2', path.join(folder, 'out'));
	};

	it('is put in a folder whose name every system can make', () => {
		const directory = exportBundle(sealed, 'Who? "A" <b>|c* D:\\e/f', path.join(folder, 'out'));
		expect(path.basename(directory)).toMatch(/^Who- -A- -b--c- D--e-f evidence \d{4}-\d\d-\d\d-\d\d-\d\d$/);
	});

	it('holds the captures, the log and their hashes, and passes its own check', () => {
		const directory = make();
		expect(path.dirname(directory)).toBe(path.join(folder, 'out'));
		expect(readFileSync(path.join(directory, 'captures', 'a.png'), 'utf8')).toBe('picture of a.png');
		expect(checkBundle(directory)).toEqual({ ok: true, files: 6, logEntries: 2, stampedThrough: null, problems: [] });
		writeFileSync(path.join(directory, 'captures', '.DS_Store'), '');
		expect(checkBundle(directory).ok).toBe(true);
	});

	it('writes no value that a spreadsheet would run', () => {
		const rows = readFileSync(path.join(make(), 'evidence.csv'), 'utf8').split('\n');
		expect(rows[1]).toContain(`"'=HYPERLINK(""http://bad.example"")"`);
		expect(rows[1]).toContain('"https://example.com/?a=1,2"');
	});

	it.each<[string, string, (directory: string) => void]>([
		['a changed file', 'evidence.csv', (directory) => appendFileSync(path.join(directory, 'evidence.csv'), 'x')],
		['a missing file', 'integrity.md', (directory) => rmSync(path.join(directory, 'integrity.md'))],
		['an added file', 'captures/b.png', (directory) => writeFileSync(path.join(directory, 'captures', 'b.png'), '')],
		['a missing manifest', 'manifest.json', (directory) => rmSync(path.join(directory, 'manifest.json'))],
		['a damaged manifest', 'manifest.json', (directory) => writeFileSync(path.join(directory, 'manifest.json'), '{')],
		[
			'a picture changed together with its hash in the manifest',
			'captures/a.png',
			(directory) => {
				writeFileSync(path.join(directory, 'captures', 'a.png'), 'other');
				edit(directory, ({ files }) => void (files['captures/a.png'] = sha256('other')));
			},
		],
		[
			'an address changed together with its hash in the manifest',
			'captures/a.png.json',
			(directory) => {
				const file = path.join(directory, 'captures', 'a.png.json');
				writeFileSync(file, readFileSync(file, 'utf8').replace('example.com', 'example.org'));
				edit(directory, ({ files }) => void (files['captures/a.png.json'] = sha256(readFileSync(file))));
			},
		],
		[
			'a log that lost its end together with its hash in the manifest',
			'log',
			(directory) => {
				const file = path.join(directory, 'case-log.jsonl');
				writeFileSync(file, `${readFileSync(file, 'utf8').split('\n')[0]}\n`);
				edit(directory, ({ files }) => void (files['case-log.jsonl'] = sha256(readFileSync(file))));
			},
		],
		['a file nobody listed', 'notes.txt', (directory) => writeFileSync(path.join(directory, 'notes.txt'), '')],
		[
			'a picture the log does not know, listed in the manifest',
			'captures/b.png',
			(directory) => {
				writeFileSync(path.join(directory, 'captures', 'b.png'), 'b');
				edit(directory, ({ files }) => void (files['captures/b.png'] = sha256('b')));
			},
		],
		[
			'a record taken out together with its line in the manifest',
			'captures/a.png.json',
			(directory) => {
				rmSync(path.join(directory, 'captures', 'a.png.json'));
				edit(directory, ({ files }) => void delete files['captures/a.png.json']);
			},
		],
		[
			'an entry of the log changed together with its hash in the manifest',
			'log',
			(directory) => {
				const file = path.join(directory, 'case-log.jsonl');
				writeFileSync(file, readFileSync(file, 'utf8').replace('"done"', '"gone"'));
				edit(directory, ({ files }) => void (files['case-log.jsonl'] = sha256(readFileSync(file))));
			},
		],
		[
			'a token the log does not know, listed in the manifest',
			'timestamps/log-1.tsr',
			(directory) => {
				mkdirSync(path.join(directory, 'timestamps'));
				writeFileSync(path.join(directory, 'timestamps', 'log-1.tsr'), 'token');
				edit(directory, ({ files }) => void (files['timestamps/log-1.tsr'] = sha256('token')));
			},
		],
		[
			'a file outside of it',
			'../../outside',
			(directory) => {
				writeFileSync(path.join(folder, 'outside'), 'x');
				edit(directory, ({ files }) => void (files['../../outside'] = sha256('x')));
			},
		],
	])('fails the check with %s', (_name, file, change) => {
		const directory = make();
		change(directory);
		const result = checkBundle(directory);
		expect(result.ok).toBe(false);
		expect(result.problems.length).toBeGreaterThan(0);
		for (const problem of result.problems) expect(problem).toContain(file);
	});

	it('never writes over a bundle made before', () => {
		jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00.000Z') });
		try {
			const directory = make();
			expect(() => exportBundle(sealed, 'Shop: 1/2', path.join(folder, 'out'))).toThrow();
			expect(checkBundle(directory).ok).toBe(true);
		} finally {
			jest.useRealTimers();
		}
	});
});

describe('the trusted timestamp', () => {
	const service = 'https://time.example/tsr';

	it('sends the service the hash of the last entry only and keeps the token, which the bundle then checks', async () => {
		logCase('note', { text: 'Rossi' }, sealed);
		setTimestampService(sealed, service);
		const fetch = answer((request) => granted(request));
		const { file, digest } = await timestampLog(sealed);
		const head = readCaseLog(sealed)[0];
		expect(digest).toBe(sha256(head.hash));
		const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(service);
		expect(Buffer.from(init.body as Uint8Array).includes(Buffer.from(digest, 'hex'))).toBe(true);
		expect(Buffer.from(init.body as Uint8Array).toString('latin1')).not.toContain('Rossi');
		expect(readCaseLog(sealed)[1]).toMatchObject({ kind: 'timestamp', service, entry: 1, digest, token: path.basename(file) });
		const directory = exportBundle(sealed, 'Shop', path.join(folder, 'out'));
		expect(checkBundle(directory)).toMatchObject({ ok: true, stampedThrough: 1 });
		const token = path.join(directory, 'timestamps', path.basename(file));
		const name = `timestamps/${path.basename(file)}`;
		writeFileSync(token, 'other');
		edit(directory, ({ files }) => void (files[name] = sha256('other')));
		expect(checkBundle(directory)).toMatchObject({ ok: false, stampedThrough: null });
		rmSync(token);
		edit(directory, ({ files }) => void delete files[name]);
		expect(checkBundle(directory)).toMatchObject({ ok: false, stampedThrough: null, problems: [expect.stringContaining(path.basename(file))] });
	});

	it.each<[string, (request: Buffer) => Buffer, number]>([
		['an error', (request) => granted(request), 500],
		['a refusal', (request) => granted(request, 2), 200],
		['a page', () => Buffer.from('<html>sign in</html>'), 200],
		['a token for something else', () => granted(Buffer.alloc(80, 1)), 200],
		['a token for this entry from an earlier request', (request) => granted(request.subarray(0, -8)), 200],
		['a token for another entry', (request) => granted(request.subarray(-14)), 200],
	])('keeps no token when the service answers with %s', async (_name, body, status) => {
		logCase('note', {}, sealed);
		setTimestampService(sealed, service);
		answer(body, status);
		await expect(timestampLog(sealed)).rejects.toThrow();
		expect(readCaseLog(sealed)).toHaveLength(1);
		expect(existsSync(path.join(sealed.case!, 'timestamps'))).toBe(false);
	});

	it('asks nobody before a service is chosen or anything is logged', async () => {
		const fetch = answer((request) => granted(request));
		logCase('note', {}, sealed);
		await expect(timestampLog(sealed)).rejects.toThrow();
		expect(() => setTimestampService(sealed, 'file:///etc/passwd')).toThrow();
		expect(() => setTimestampService(resolveWorkspace('default'), service)).toThrow();
		setTimestampService(sealed, service);
		setTimestampService(sealed, '');
		await expect(timestampLog(sealed)).rejects.toThrow();
		rmSync(caseLogFile(sealed)!);
		setTimestampService(sealed, service);
		await expect(timestampLog(sealed)).rejects.toThrow();
		expect(fetch).not.toHaveBeenCalled();
		expect(readdirSync(sealed.case!)).not.toContain('timestamps');
	});
});
