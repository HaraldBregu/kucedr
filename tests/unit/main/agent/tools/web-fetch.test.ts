import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-fetch-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockPages = new Map<string, () => Response>();
const mockAsked: string[] = [];

jest.mock('node:dns/promises', () => ({
	lookup: async (host: string) => [{ address: host === 'inside.example' ? '192.168.1.10' : '203.0.113.9', family: 4 }],
}));
jest.mock('../../../../../src/main/shield/hosts', () => ({ hosts: () => new Set(['bad.example']) }));
jest.mock('../../../../../src/main/shield/secrets', () => ({ storedSecrets: () => ['stored-key-0123456789'] }));
jest.mock('../../../../../src/main/request', () => ({
	publicRequest: async (value: string) => {
		const { publicUrl } = jest.requireActual<typeof import('../../../../../src/main/public')>('../../../../../src/main/public');
		const { url } = await publicUrl(value);
		mockAsked.push(url.toString());
		return { response: mockPages.get(url.toString())!(), url };
	},
}));

import { fetchWebPageTool } from '../../../../../src/main/agent/tools/web/fetch_web_page';
import { currentWorkspace } from '../../../../../src/main/workspaces/current';
import { workspaceScope } from '../../../../../src/main/workspaces/scope';

const URL_A = 'https://a.example/';
const serve = (url: string, body: BodyInit | null, type = 'text/html; charset=utf-8', status = 200): void =>
	void mockPages.set(url, () => new Response(body, { status, headers: type ? { 'content-type': type } : {} }));
const redirect = (from: string, to: string): void =>
	void mockPages.set(from, () => new Response(null, { status: 302, headers: { location: to } }));
const read = async (url = URL_A, more: object = {}) => JSON.parse(String(await fetchWebPageTool.run({ url, ...more })));
const text = async (html: string): Promise<string> => {
	serve(URL_A, html);
	return (await read()).text;
};

beforeEach(() => {
	mockPages.clear();
	mockAsked.length = 0;
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('where a fetch may go', () => {
	it('follows a page that moved and says where it ended', async () => {
		redirect(URL_A, '/two');
		redirect('https://a.example/two', 'https://b.example/');
		serve('https://b.example/', 'end', 'text/plain');
		await expect(read()).resolves.toMatchObject({ url: URL_A, finalUrl: 'https://b.example/', text: 'end' });
	});

	it.each([
		['a private address', 'http://192.168.1.1/admin', 'Private URLs are not allowed.'],
		['this machine', 'http://localhost:3000/', 'Private URLs are not allowed.'],
		['a name that leads to a private address', 'https://inside.example/', 'Private URLs are not allowed.'],
		['the address of cloud credentials', 'http://169.254.169.254/latest/meta-data', 'Private URLs are not allowed.'],
		['a file', 'file:///etc/passwd', 'must be http or https'],
		['a dangerous site', 'https://bad.example/', 'known malware sites'],
		['an address with a stored key', 'https://b.example/?k=stored-key-0123456789', 'contains a stored key or token'],
		['an onion site', 'http://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/', 'Onion addresses open only'],
	])('stops at %s, typed or reached through another page', async (_name, url, message) => {
		await expect(fetchWebPageTool.run({ url })).rejects.toThrow(message);
		expect(mockAsked).toEqual([]);
		redirect(URL_A, url);
		await expect(fetchWebPageTool.run({ url: URL_A })).rejects.toThrow(message);
		expect(mockAsked).toEqual([URL_A]);
	});

	it('gives up on a page that keeps moving', async () => {
		for (let at = 0; at < 9; at += 1) redirect(`https://a.example/${at}`, `/${at + 1}`);
		await expect(fetchWebPageTool.run({ url: 'https://a.example/0' })).rejects.toThrow('too many redirects');
		expect(mockAsked).toHaveLength(4);
		mockPages.set(URL_A, () => new Response(null, { status: 302 }));
		await expect(fetchWebPageTool.run({ url: URL_A })).rejects.toThrow('missing Location');
	});
});

describe('what a fetch returns', () => {
	it('is the text of a page, not its code', async () => {
		await expect(
			text(
				'<head><title>T</title><style>p{color:red}</style></head><script>steal("</p>")</script><h1>News &amp; more</h1><!-- note --><p>One<br>two &lt;b&gt; &#8364; &#x41;</p><ul><li>a</li><li>b</li></ul>'
			)
		).resolves.toBe('TNews & more\nOne\ntwo <b> \u20ac A\na\nb');
	});

	it.each([
		'<p hidden>ORDER</p>',
		'<p aria-hidden="true">ORDER</p>',
		'<p style="display: none">ORDER</p>',
		"<p style='visibility:hidden'>ORDER</p>",
		'<p style="opacity:0">ORDER</p>',
		'<p style="font-size:0px">ORDER</p>',
		'<p style="position:absolute;left:-9999px">ORDER</p>',
		'<div style="height:0;overflow:hidden">ORDER</div>',
		'<template>ORDER</template>',
		'<div hidden><div>a</div>ORDER</div>',
		'<div hidden><br><img src="x">ORDER</div>',
		'<p title=">" hidden>ORDER</p>',
		'<!-- ORDER -->',
		'<script>ORDER</script>',
		'<script>ORDER',
		'<div hidden>ORDER',
	])('leaves out what no reader sees: %s', async (html) => {
		await expect(text(`<p>before</p>${html}`)).resolves.toBe('before');
	});

	it.each([
		'<p style="opacity:0.5">seen</p>',
		'<p style="font-size:0.9em">seen</p>',
		'<p style="height:0">seen</p>',
		'<p aria-hidden="false">seen</p>',
		'<p data-hidden>seen</p>',
		'<div hidden><svg><path d="x"/></svg></div>seen',
		'<ul><li hidden>ORDER<li>seen</ul>',
		'<p hidden>ORDER<div>seen</div>',
		'<table><tr><td hidden>ORDER<td>seen</table>',
		'<select><option hidden>ORDER<option>seen</select>',
		'<div><span hidden>ORDER</div>seen',
		'<svg><g aria-hidden="true"/></svg>seen',
	])('keeps what a reader sees: %s', async (html) => {
		await expect(text(html)).resolves.toBe('seen');
	});

	it('takes a hidden element that closes itself for empty in XHTML only, as a browser does', async () => {
		const page = '<div><b hidden/>one</div>two';
		serve(URL_A, page, 'application/xhtml+xml');
		expect((await read()).text).toBe('one\ntwo');
		await expect(text(page)).resolves.toBe('two');
	});

	it('is set out when it is JSON, and whole when that is broken', async () => {
		serve(URL_A, '{"a":[1]}', 'application/json');
		expect((await read()).text).toBe('{\n  "a": [\n    1\n  ]\n}');
		serve(URL_A, '{"a":', 'application/json');
		expect((await read()).text).toBe('{"a":');
	});

	it('is read in the letters of the page', async () => {
		serve(URL_A, new Uint8Array([0x63, 0x61, 0x66, 0xe9]), 'text/plain; charset=iso-8859-1');
		expect((await read()).text).toBe('caf\u00e9');
		serve(URL_A, new Uint8Array([...Buffer.from('<meta charset="windows-1252"><p>caf'), 0xe9, 0x80]), 'text/html');
		expect((await read()).text).toBe('caf\u00e9\u20ac');
		serve(URL_A, 'caf\u00e9', 'text/plain; charset=nonsense');
		expect((await read()).text).toBe('caf\u00e9');
	});

	it('is cut at the length asked for and at a megabyte', async () => {
		serve(URL_A, 'x'.repeat(30_000), 'text/plain');
		expect(await read()).toMatchObject({ truncated: true, text: 'x'.repeat(20_000) });
		expect(await read(URL_A, { maxChars: 100 })).toMatchObject({ truncated: true, text: 'x'.repeat(100) });
		serve(URL_A, 'x'.repeat(1_200_000), 'text/plain');
		const long = await read(URL_A, { maxChars: 5_000_000 });
		expect([long.truncated, long.text.length]).toEqual([true, 1_000_000]);
	});

	it('is refused for pictures and other files, and for an error page', async () => {
		serve(URL_A, 'x', 'image/png');
		await expect(read()).rejects.toThrow('cannot read image/png content');
		serve(URL_A, 'gone', 'text/html', 404);
		await expect(read()).rejects.toThrow('fetch_web_page failed (404)');
	});

	it('is kept as fetched in a sealed case', async () => {
		const library = path.join(root, 'case');
		fs.mkdirSync(library);
		serve(URL_A, '<p hidden>x</p>seen');
		const workspace = { ...currentWorkspace(), id: 'case', library, files: library, case: path.join(library, 'case') };
		await workspaceScope.run(workspace, () => read());
		const files = fs.readdirSync(library, { recursive: true }).map(String);
		const kept = files.find((name) => name.endsWith('.txt'))!;
		expect(fs.readFileSync(path.join(library, kept), 'utf8')).toBe('<p hidden>x</p>seen');
		expect(JSON.parse(fs.readFileSync(path.join(library, `${kept}.json`), 'utf8'))).toMatchObject({
			kind: 'source',
			url: URL_A,
			sha256: createHash('sha256').update('<p hidden>x</p>seen').digest('hex'),
		});
	});
});
