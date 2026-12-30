import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'kucedr-local-resource-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { app, net, protocol, session } from 'electron';
import { appDirectory } from '../../../../src/main/apps/app_directory';
import { APP_RESOURCE_SCHEME, appResourceUrl, isAppRendererPage, isTrustedAppRendererUrl, registerLocalResourceProtocolHandler } from '../../../../src/main/protocol';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const project = path.join(root, 'project');
const outside = path.join(root, 'outside');
type Handler = (request: Request) => Promise<Response>;
let main: Handler;
let view: Handler;
let mainApp: Handler;
let viewApp: Handler;
const put = (file: string, content: string): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, content);
};
const get = async (handler: Handler, address: string, headers = {}): Promise<[number, string]> => {
	const response = await handler(new Request(address, { headers }));
	return [response.status, await response.text()];
};

beforeEach(() => {
	put(path.join(root, 'settings', 'workspaces.json'), JSON.stringify({ workspaces: [{ id: PROJECT, name: 'Project', folder: project }] }));
	put(path.join(resolveWorkspace('default').files, 'made/a b.png'), 'default picture');
	put(path.join(resolveWorkspace(PROJECT).files, 'plan.png'), 'project picture');
	put(path.join(outside, 'private.png'), 'private picture');
	put(path.join(outside, 'keys.txt'), 'private text');
	jest.mocked(net.fetch).mockImplementation(async (url) => new Response(readFileSync(fileURLToPath(String(url)), 'utf8')));
	registerLocalResourceProtocolHandler({ error: jest.fn() });
	const app = jest.mocked(session.fromPartition).mock.results.at(-1)?.value as Electron.Session;
	const handlers = (target: Electron.Protocol): Map<string, Handler> => new Map(jest.mocked(target.handle).mock.calls as never);
	[main, mainApp] = ['local-resource', APP_RESOURCE_SCHEME].map((scheme) => handlers(protocol).get(scheme) as Handler);
	[view, viewApp] = ['local-resource', APP_RESOURCE_SCHEME].map((scheme) => handlers(app.protocol).get(scheme) as Handler);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('shows the media of a workspace', async () => {
	await expect(get(main, 'local-resource://agent/made/a%20b.png')).resolves.toEqual([200, 'default picture']);
	await expect(get(main, `local-resource://agent/plan.png?workspace=${PROJECT}`)).resolves.toEqual([200, 'project picture']);
	await expect(get(main, 'local-resource://agent/made/a%20b.png', { range: 'bytes=0-6' })).resolves.toEqual([206, 'default']);
});

it('lets an app see only the default workspace', async () => {
	await expect(get(view, 'local-resource://agent/made/a%20b.png')).resolves.toEqual([200, 'default picture']);
	const [status, body] = await get(view, `local-resource://agent/plan.png?workspace=${PROJECT}`);
	expect([status, body]).toEqual([500, '']);
	await expect(get(view, `local-resource://file${outside}/private.png`)).resolves.toEqual([403, '']);
});

it('gives out nothing outside the workspace and no other kind of file', async () => {
	const { files } = resolveWorkspace('default');
	symlinkSync(path.join(outside, 'private.png'), path.join(files, 'linked.png'));
	symlinkSync(path.join(outside, 'keys.txt'), path.join(outside, 'keys.png'));
	put(path.join(files, 'notes.txt'), 'notes');

	for (const address of ['agent/linked.png', `agent/${encodeURIComponent('../../outside/private.png')}`, 'agent/notes.txt', `file${outside}/keys.txt`, `file${outside}/keys.png`, 'elsewhere/a.png']) {
		const [status, body] = await get(main, `local-resource://${address}`);
		expect([address, status >= 400, body]).toEqual([address, true, '']);
	}
	expect(net.fetch).not.toHaveBeenCalled();
});

it('runs no script from a drawing', async () => {
	put(path.join(resolveWorkspace('default').files, 'logo.svg'), '<svg/>');
	const response = await main(new Request('local-resource://agent/logo.svg'));

	expect(response.headers.get('content-security-policy')).toBe("script-src 'none'");
	expect(response.headers.get('x-content-type-options')).toBe('nosniff');
});

it('keeps an app shown inside the main window off the network and in its own folder', async () => {
	const folder = appDirectory('draw');
	put(path.join(folder, 'index.html'), '<p>draw</p>');
	symlinkSync(path.join(outside, 'keys.txt'), path.join(folder, 'linked.txt'));
	const page = await mainApp(new Request(appResourceUrl(path.join(folder, 'index.html'), 'draw')));

	expect(await page.text()).toBe('<p>draw</p>');
	expect(page.headers.get('content-security-policy')).toMatch(/^default-src 'none';/);
	expect(page.headers.get('content-security-policy')).not.toMatch(/https?:|\*/);
	for (const handler of [mainApp, viewApp]) {
		await expect(get(handler, `${APP_RESOURCE_SCHEME}://draw/linked.txt`)).resolves.toEqual([403, '']);
		await expect(get(handler, `${APP_RESOURCE_SCHEME}://draw/gone.html`)).resolves.toEqual([404, '']);
		await expect(get(handler, `${APP_RESOURCE_SCHEME}://draw/`)).resolves.toEqual([403, '']);
	}
	expect(() => appResourceUrl(path.join(folder, '..', 'other', 'index.html'), 'draw')).toThrow('outside');
	expect(() => appResourceUrl(path.join(folder, 'index.html'), '../draw')).toThrow('Invalid app ID');
});

it('takes only its own pages for the app', () => {
	const page = (name: string): string => pathToFileURL(path.join(app.getAppPath(), 'out/renderer', name)).href;
	const { ELECTRON_RENDERER_URL: dev } = process.env;
	delete process.env.ELECTRON_RENDERER_URL;
	try {
		expect([isTrustedAppRendererUrl(`${page('index.html')}#/home`), isTrustedAppRendererUrl(page('app.html'))]).toEqual([true, false]);
		expect(['index.html', 'app.html', 'bots.html', 'browser.html'].map((name) => isAppRendererPage(page(name)))).toEqual([true, true, true, true]);
		for (const url of [page('evil.html'), page('../index.html'), 'file:///tmp/out/renderer/index.html', 'http://localhost:5173/', 'https://example.com/index.html', 'about:blank', '', undefined])
			expect([url, isTrustedAppRendererUrl(url), isAppRendererPage(url)]).toEqual([url, false, false]);

		process.env.ELECTRON_RENDERER_URL = 'http://localhost:5173';
		expect([isTrustedAppRendererUrl('http://localhost:5173/index.html'), isTrustedAppRendererUrl('http://localhost:5174/')]).toEqual([true, false]);
	} finally {
		if (dev === undefined) delete process.env.ELECTRON_RENDERER_URL;
		else process.env.ELECTRON_RENDERER_URL = dev;
	}
});
