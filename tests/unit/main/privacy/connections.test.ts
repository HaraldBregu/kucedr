import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../../..');
const MODULES = [
	'(?:node:)?https?',
	'(?:node:)?http2',
	'undici',
	'ws',
	'grammy',
	"openai(?:/[^']*)?",
	'@anthropic-ai/sdk',
	'@supabase/supabase-js',
	'playwright-core',
	String.raw`@modelcontextprotocol/sdk/client/(?:streamableHttp|sse|websocket|auth)\.js`,
].join('|');
const OUTBOUND = new RegExp(
	[
		String.raw`(?<!\w)fetch\((?!pathToFileURL\()`,
		String.raw`publicRequest\(`,
		String.raw`\b(?:openai|anthropic)Client\(`,
		String.raw`privacyWebSocket\(`,
		String.raw`\bnet\.request\(`,
		String.raw`new (?:WebSocket|EventSource|XMLHttpRequest)\(`,
		String.raw`sendBeacon\(`,
		String.raw`loadURL\(\s*['"\x60]https?:`,
		String.raw`autoUpdater\.(?:checkForUpdates|downloadUpdate)\(`,
		String.raw`^import (?!type\b)[^;]*from '(?:${MODULES})'`,
		String.raw`\b(?:import|require)\('(?:${MODULES})'\)`,
	].join('|'),
	'm'
);
const TRANSPORT = 'src/main/privacy/transport.ts';
const INBOUND = 'src/main/tasks/tasks_hook_serve.ts';
// Also listens, for the commands of the sandbox, and passes on what they ask of a site the user allowed.
const PROXY = 'src/main/agent/sandbox/proxy.ts';
// Its fetch serves only the app's own local-resource scheme to the PDF window.
const LOCAL = 'src/main/export.ts';
const LISTED: Record<string, string> = {
	'src/main/models/adapters/': 'chat',
	'src/main/agent/runner/run_is_transient_model_error.ts': 'chat',
	// The model SDK clients and the fetch they are built with; they have no destination of their own.
	'src/main/shared/sdk_fetch.ts': 'chat',
	'src/main/shared/anthropic_client.ts': 'chat',
	'src/main/shared/openai_client.ts': 'chat',
	'src/main/models/live.ts': 'modelLists',
	'src/main/models/loaded.ts': 'modelLists',
	'src/main/ipc/provider.ts': 'modelLists',
	'src/main/providers/login.ts': 'modelLists',
	'src/main/agent/tools/model/': 'extensions',
	[PROXY]: 'extensions',
	'src/main/case/timestamp.ts': 'caseServices',
	'src/main/agent/tools/web/browser/': 'browsing',
	'src/main/agent/tools/web/use_web_browser.ts': 'browsing',
	'src/main/agent/tools/web/fetch_web_page.ts': 'pages',
	'src/main/request.ts': 'pages',
	'src/main/unfurl.ts': 'previews',
	'src/main/remote_image.ts': 'previews',
	'src/main/cloud/': 'account',
	'src/main/messaging/': 'account',
	'src/main/storage/cloud/': 'backup',
	'src/main/drive/': 'drive',
	'src/main/updater.ts': 'updates',
	'src/main/ipc/app.ts': 'updates',
	'src/main/mcp/': 'tools',
	'src/main/ipc/mcp.ts': 'tools',
	'src/main/agent/tools/mcp/': 'tools',
	'src/main/plugins/plugins_catalog.ts': 'catalogue',
	'src/main/plugins/plugins_download.ts': 'catalogue',
	'src/main/bots/registry.ts': 'catalogue',
	'src/main/privacy/websocket.ts': 'media',
	'src/main/search/': 'search',
	'src/main/coding/': 'coding',
	// What the extensions of a bot's terminal start with; it posts only to the app's own loopback hook.
	'src/main/terminal/extension.ts': 'coding',
};

const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');

test('every file that makes an outbound call maps to a row of the Privacy destinations list', () => {
	const files = ['src/main', 'src/preload', 'src/shared', 'src/renderer'].flatMap((directory) =>
		readdirSync(path.join(ROOT, directory), { recursive: true, encoding: 'utf8' })
			.map((file) => `${directory}/${file.split(path.sep).join('/')}`)
			.filter((file) => /\.tsx?$/.test(file) && file !== TRANSPORT && file !== INBOUND && file !== LOCAL && OUTBOUND.test(read(file)))
	);
	expect(files.length).toBeGreaterThan(0);
	expect(files.filter((file) => !Object.keys(LISTED).some((prefix) => file.startsWith(prefix)))).toEqual([]);
});

test('the PDF export serves only local files and cancels every network request', () => {
	const source = read(LOCAL);
	expect(source.match(/fetch\(/g)).toHaveLength(1);
	expect(source).toContain('session.protocol.handle(LOCAL_RESOURCE_SCHEME, ({ url }) => net.fetch(url))');
	expect(source).toContain("cancel: url !== PAGE_URL && !url.startsWith('data:') && !url.startsWith(`${LOCAL_RESOURCE_SCHEME}:`)");
});

test('every mapped row is on the page and has its text in both languages', () => {
	const page = read('src/renderer/src/pages/settings/pages/privacy/Destinations.tsx');
	const locales = ['en', 'it'].map(
		(locale) => JSON.parse(read(`resources/i18n/${locale}/main.json`)).settings.privacy.destinations
	);
	const missing = [...new Set(Object.values(LISTED))].filter(
		(key) => !page.includes(`destinations.${key}'`) || locales.some((strings) => typeof strings[key] !== 'string')
	);
	expect(missing).toEqual([]);
});

test.each([INBOUND, PROXY])('the listener of %s binds to the loopback address and never to every interface', (file) => {
	const source = read(file);
	expect(source).toContain("listen(0, '127.0.0.1'");
	expect(source).not.toMatch(/0\.0\.0\.0|'::'/);
});
