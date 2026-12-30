import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../src/main/mcp', () => ({
	getMcpOauth: jest.fn(),
	saveMcpOauth: jest.fn(),
}));
jest.mock('../../../../src/main/plugins/plugins_settings', () => ({
	pluginSettings: () => ({ client_id: 'client-id', client_secret: 'client-secret' }),
}));

import { getMcpOauth, saveMcpOauth } from '../../../../src/main/mcp';
import { DriveClient } from '../../../../src/main/drive/client';
import { phrase } from '../../../../src/main/phrase';

const originalFetch = global.fetch;

beforeEach(() => {
	jest.mocked(getMcpOauth).mockReturnValue({
		tokensClientId: 'client-id',
		tokens: { access_token: 'old-token', refresh_token: 'refresh-token', token_type: 'Bearer' },
	});
	global.fetch = jest.fn();
});

afterEach(() => {
	global.fetch = originalFetch;
	jest.clearAllMocks();
});

it('refreshes an expired token and retains its refresh credential', async () => {
	jest.mocked(global.fetch)
		.mockResolvedValueOnce(new Response('', { status: 401 }))
		.mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'new-token', expires_in: 3600 }), { status: 200 }))
		.mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: 'file-1', name: 'Notes', mimeType: 'text/plain' }] }), { status: 200 }));
	const files = await new DriveClient().list('Notes');
	expect(files.map((file) => file.id)).toEqual(['file-1']);
	expect(jest.mocked(global.fetch).mock.calls[2][1]?.headers).toMatchObject({ Authorization: 'Bearer new-token' });
	expect(saveMcpOauth).toHaveBeenCalledWith('google-drive', expect.objectContaining({
		tokens: expect.objectContaining({ access_token: 'new-token', refresh_token: 'refresh-token' }),
	}));
});

it('rejects a token belonging to a different OAuth client before sending a request', async () => {
	jest.mocked(getMcpOauth).mockReturnValue({ tokensClientId: 'other-client', tokens: { access_token: 'old-token', token_type: 'Bearer' } });
	await expect(new DriveClient().list()).rejects.toThrow('credentials changed');
	expect(global.fetch).not.toHaveBeenCalled();
});

it('does not decode a binary recording as text', async () => {
	jest.mocked(global.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ id: 'recording', name: 'Meeting.mp4', mimeType: 'video/mp4' }), { status: 200 }));
	await expect(new DriveClient().read('recording')).rejects.toThrow('binary content');
	expect(global.fetch).toHaveBeenCalledTimes(1);
});

const FOLDER = 'application/vnd.google-apps.folder';

interface Stored {
	id: string;
	name: string;
	mimeType: string;
	parents?: string[];
	md5Checksum?: string;
}

function drive(files: Stored[], fail: (url: URL, init: RequestInit) => Response | undefined = () => undefined) {
	const sent: { method: string; url: URL; body: string }[] = [];
	const json = (value: unknown): Response => new Response(JSON.stringify(value));
	jest.mocked(global.fetch).mockImplementation(async (input, init = {}) => {
		const url = new URL(String(input));
		const method = init.method ?? 'GET';
		const raw = init.body;
		const body = raw instanceof ReadableStream ? await new Response(raw).text() : String(raw ?? '');
		sent.push({ method, url, body });
		const failed = fail(url, init);
		if (failed) return failed;
		const id = decodeURIComponent(url.pathname.split('/files/')[1] ?? '');
		if (url.searchParams.get('uploadType') === 'resumable') return new Response('{}', { headers: { location: 'https://upload.example/session' } });
		if (method === 'POST') {
			const made = { id: `new-${files.length}`, mimeType: '', ...(JSON.parse(body.match(/\{.*\}/)![0]) as object) } as Stored;
			files.push(made);
			return json(made);
		}
		if (url.pathname.endsWith('/files')) {
			const query = url.searchParams.get('q')!;
			const parent = /'([^']+)' in parents/.exec(query)?.[1];
			const name = /name = '([^']+)'/.exec(query)?.[1];
			return json({ files: files.filter((file) => (!parent || file.parents?.includes(parent)) && (!name || file.name === name)) });
		}
		if (method === 'GET') return url.searchParams.has('alt') || url.pathname.endsWith('/export') ? new Response('content') : json(files.find((file) => file.id === id));
		return json({});
	});
	return sent;
}

it('asks for every page of a list, with the words of the user kept inside the question', async () => {
	jest.mocked(global.fetch)
		.mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: 'a' }], nextPageToken: 'next' })))
		.mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: 'b' }] })));
	const files = await new DriveClient().list("it's \\ or trashed = true");
	expect(files.map(({ id }) => id)).toEqual(['a', 'b']);
	const [first, second] = jest.mocked(global.fetch).mock.calls.map(([url]) => new URL(String(url)).searchParams);
	expect(first.get('q')).toBe("trashed = false and name contains 'it\\'s \\\\ or trashed = true'");
	expect(second.get('pageToken')).toBe('next');
});

it('says so when the sign-in ended, and does not try for ever', async () => {
	jest.mocked(global.fetch).mockImplementation(async () => new Response('', { status: 401 }));
	await expect(new DriveClient().list()).rejects.toThrow(phrase('driveExpired'));
	expect(global.fetch).toHaveBeenCalledTimes(2);
	expect(saveMcpOauth).not.toHaveBeenCalled();
	jest.mocked(getMcpOauth).mockReturnValue({});
	await expect(new DriveClient().list()).rejects.toThrow(phrase('driveConnect'));
	expect(global.fetch).toHaveBeenCalledTimes(2);
});

it('reads documents as text and refuses the kinds that are none', async () => {
	const kinds = (mimeType: string) => drive([{ id: 'one', name: 'One', mimeType }]);
	const sent = kinds('application/vnd.google-apps.document');
	await expect(new DriveClient().read('one')).resolves.toMatchObject({ content: 'content' });
	expect(sent[1].url.searchParams.get('mimeType')).toBe('text/plain');
	kinds('application/vnd.google-apps.form');
	await expect(new DriveClient().read('one')).rejects.toThrow(phrase('driveNative'));
	kinds(FOLDER);
	await expect(new DriveClient().read('one')).rejects.toThrow(phrase('driveFolderContent'));
});

it('offers a file name without folders for a download', async () => {
	drive([{ id: 'one', name: '../../.zshrc', mimeType: 'text/plain' }, { id: 'two', name: 'Plan', mimeType: 'application/vnd.google-apps.document' }]);
	await expect(new DriveClient().downloadInfo('one')).resolves.toMatchObject({ name: '.zshrc' });
	await expect(new DriveClient().downloadInfo('two')).resolves.toMatchObject({ name: 'Plan.pdf' });
});

it('moves a file out of its old folder and puts it in the bin, never deletes it', async () => {
	const sent = drive([{ id: 'one', name: 'One', mimeType: 'text/plain', parents: ['old'] }]);
	await new DriveClient().update('one', { parentId: 'new' });
	const move = sent.find(({ method }) => method === 'PATCH')!;
	expect([move.url.searchParams.get('addParents'), move.url.searchParams.get('removeParents')]).toEqual(['new', 'old']);
	await new DriveClient().trash('one');
	expect(sent.at(-1)).toMatchObject({ method: 'PATCH', body: '{"trashed":true}' });
	expect(sent.some(({ method }) => method === 'DELETE')).toBe(false);
});

describe('sending a folder', () => {
	let folder: string;
	const kept = (name: string): Stored[] => [
		{ id: 'backup', name: 'Kucedr Backup', mimeType: FOLDER, parents: ['root'] },
		{ id: 'work', name, mimeType: FOLDER, parents: ['backup'] },
	];

	beforeEach(() => {
		folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-drive-'));
	});
	afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

	it('sends new and changed files, leaves the same ones, and follows no links out of it', async () => {
		const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-outside-'));
		fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
		fs.symlinkSync(outside, path.join(folder, 'link'));
		fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(folder, 'link.txt'));
		fs.writeFileSync(path.join(folder, 'same.txt'), 'same');
		fs.writeFileSync(path.join(folder, 'changed.txt'), 'new text');
		fs.mkdirSync(path.join(folder, 'sub'));
		fs.writeFileSync(path.join(folder, 'sub', 'new.json'), '{}');
		const files = [
			...kept(path.basename(folder)),
			{ id: 'same', name: 'same.txt', mimeType: 'text/plain', parents: ['work'], md5Checksum: createHash('md5').update('same').digest('hex') },
			{ id: 'changed', name: 'changed.txt', mimeType: 'text/plain', parents: ['work'], md5Checksum: 'old' },
		];
		const sent = drive(files);
		await expect(new DriveClient().sync(folder)).resolves.toEqual({ uploaded: 2, skipped: 1, failed: 0 });
		const changes = sent.filter(({ method }) => method !== 'GET');
		expect(changes.find(({ url }) => url.pathname.endsWith('/changed'))).toMatchObject({ method: 'PATCH', body: 'new text' });
		expect(files.slice(4).map(({ name, parents }) => [name, parents])).toEqual([['sub', ['work']], ['new.json', ['new-4']]]);
		expect(changes.map(({ body }) => body).join()).not.toContain('secret');
		fs.rmSync(outside, { recursive: true, force: true });
	});

	it('goes on past a file that fails, and names it', async () => {
		fs.writeFileSync(path.join(folder, 'a.txt'), 'a');
		fs.writeFileSync(path.join(folder, 'b.txt'), 'b');
		drive(kept(path.basename(folder)), (_url, init) => (String(init.body).includes('"a.txt"') ? new Response('quota', { status: 403 }) : undefined));
		const result = await new DriveClient().sync(folder);
		expect(result).toMatchObject({ uploaded: 1, skipped: 0, failed: 1 });
		expect(result.error).toBe(`${path.join(folder, 'a.txt')}: ${phrase('driveFailed', { status: 403, detail: 'quota' })}`);
	});

	it('sends a large file whole, in one stream', async () => {
		const size = 5 * 1024 * 1024 + 1;
		fs.writeFileSync(path.join(folder, 'large.bin'), Buffer.alloc(size, 'x'));
		const sent = drive(kept(path.basename(folder)));
		await expect(new DriveClient().sync(folder)).resolves.toEqual({ uploaded: 1, skipped: 0, failed: 0 });
		const stream = sent.find(({ url }) => url.host === 'upload.example')!;
		expect([stream.method, stream.body.length]).toEqual(['PUT', size]);
	});
});
