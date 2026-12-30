import { _electron as electron } from '@playwright/test';
import childProcess from 'node:child_process';
import { lookup } from 'node:dns/promises';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

const executable = process.argv[2];
const idleMinutes = Number(process.argv[3] ?? 30);
if (!executable || !(idleMinutes >= 0)) {
	console.error('Usage: node scripts/network.mjs <packaged executable> [idle minutes, default 30]');
	process.exit(1);
}

const UPDATES = ['github.com', 'api.github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'];
const ALLOWED = { setup: ['raw.githubusercontent.com', ...UPDATES], chat: UPDATES };
const SYSTEM = process.platform === 'win32' ? ['wpad'] : [];
const PORT = 11434;
const MODEL = 'network-check';
const END = 'Network check complete.';
const CONTROL = `http://127.0.0.1:${PORT}/control`;

const server = createServer((request, response) => {
	if (request.method === 'GET') {
		response.setHeader('content-type', 'application/json');
		return response.end(JSON.stringify({ data: [{ id: MODEL }] }));
	}
	let body = '';
	request.on('data', (chunk) => (body += chunk));
	request.on('end', () => {
		if (!JSON.parse(body || '{}').stream) {
			response.setHeader('content-type', 'application/json');
			return response.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: 'Network check' }, finish_reason: 'stop' }] }));
		}
		response.setHeader('content-type', 'text/event-stream');
		response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: END }, finish_reason: null }] })}\n\n`);
		response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
		response.end('data: [DONE]\n\n');
	});
});
await new Promise((resolve) => {
	server.once('error', (error) => {
		console.error(`Could not listen on port ${PORT} (${error.code}). Quit Ollama first.`);
		process.exit(1);
	});
	server.listen(PORT, '::', resolve);
});

const dataDir = await mkdtemp(path.join(os.tmpdir(), 'kucedr-network-'));
const netLog = path.join(dataDir, 'netlog.json');
const flags = ['--use-mock-keychain', '--password-store=basic'];
const records = [];
let nodeControl = false;
let chromiumControl = false;
let asleep = false;
let info;
let setupAt;
let chatAt;
let controlAt;
let tick = Date.now();
const watch = setInterval(() => {
	if (Date.now() - tick > 10_000) asleep = true;
	tick = Date.now();
}, 1000);
try {
	const spawn = childProcess.spawn;
	childProcess.spawn = (...args) => {
		const child = spawn(...args);
		let previous = '';
		createInterface({ input: child.stderr }).on('line', (line) => {
			const host =
				line.match(/^NET \d+: connect: find host (\S+)/)?.[1] ??
				(previous.includes('only one address found')
					? undefined
					: line.match(/^NET \d+: connect: attempting to connect to (.+):\d+ \(addressType/)?.[1]);
			if (host) records.push({ time: Date.now(), source: 'node', host });
			if (line.includes(`:${PORT} (addressType`)) nodeControl = true;
			if (line.startsWith('NET ')) previous = line;
		});
		return child;
	};
	const app = await electron
		.launch({
			executablePath: path.resolve(executable),
			args: [`--user-data-dir=${dataDir}`, `--log-net-log=${netLog}`, ...flags],
			env: { ...process.env, NODE_DEBUG: 'net', KUCEDR_E2E_DATA_ROOT: dataDir },
		})
		.finally(() => {
			childProcess.spawn = spawn;
		});
	try {
		const page = await app.firstWindow();
		const start = page.getByRole('button', { name: 'Get started', exact: true });
		await start.waitFor();
		info = await app.evaluate(({ app }) => ({ version: app.getVersion(), packaged: app.isPackaged, arch: process.arch }));
		await new Promise((resolve) => setTimeout(resolve, idleMinutes * 60_000));

		setupAt = Date.now();
		await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((window) => window.show()));
		await start.click();
		await page.getByRole('button', { name: 'Skip', exact: true }).click();
		await page.getByRole('heading', { name: 'Install plugins' }).waitFor();
		const ollama = page.locator("xpath=//*[normalize-space(text())='Ollama']/ancestor::*[.//button][1]");
		await ollama.getByRole('button', { name: 'Install', exact: true }).click();
		await ollama.getByRole('button', { name: 'Uninstall', exact: true }).waitFor({ timeout: 120_000 });
		await page.getByRole('button', { name: 'Continue', exact: true }).click();
		await page.getByRole('heading', { name: 'Connect a model' }).waitFor();
		await page.getByRole('button', { name: 'Continue', exact: true }).click();
		await page.getByRole('heading', { name: 'Set up your chat' }).waitFor({ timeout: 120_000 });
		await page.getByTestId('setup-assistant').getByRole('button', { name: 'Chat model' }).click();
		await page.getByRole('menuitemradio', { name: new RegExp(MODEL, 'i') }).first().click();
		await page.getByRole('button', { name: 'Continue', exact: true }).click();
		await page.getByRole('heading', { name: 'Check permissions' }).waitFor();
		const [chat] = await Promise.all([
			app.waitForEvent('window'),
			page.getByRole('button', { name: 'Finish', exact: true }).click(),
		]);
		await chat.locator('[data-slot="home-composer-shell"]').waitFor();

		chatAt = Date.now();
		const editor = chat.locator('[data-slot="home-composer-shell"] [role="textbox"]');
		await editor.fill('Say hello.');
		await editor.press('Enter');
		await chat.getByText(END, { exact: true }).last().waitFor({ timeout: 60_000 });
		await new Promise((resolve) => setTimeout(resolve, 10_000));

		controlAt = Date.now();
		await app.evaluate(({ net }, url) => net.fetch(url).then((response) => response.status), CONTROL);
	} finally {
		const child = app.process();
		const exited = new Promise((resolve) =>
			child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve)
		);
		await Promise.race([app.close(), exited]);
	}

	const log = JSON.parse(await readFile(netLog, 'utf8'));
	const types = log.constants.logEventTypes;
	const offset = Number(log.constants.timeTickOffset);
	for (const event of log.events) {
		const request = event.type === types.URL_REQUEST_START_JOB && /^(https?|wss?):/.test(event.params?.url ?? '');
		const lookup = event.type === types.HOST_RESOLVER_MANAGER_REQUEST && event.params?.host;
		if (!request && !lookup) continue;
		if (request && event.params.url === CONTROL) {
			chromiumControl = true;
			continue;
		}
		const value = request ? event.params.url : event.params.host;
		const host = new URL(value.includes('://') ? value : `http://${value}`).hostname.replace(/^\[|\]$/g, '');
		records.push({ time: offset + Number(event.time), source: 'chromium', host });
	}
} finally {
	clearInterval(watch);
	server.close();
	await rm(dataDir, { recursive: true, force: true });
}

// The app looks some names up itself and connects to the address it checked, such as for a plugin's icon.
const names = new Map();
for (const host of new Set(Object.values(ALLOWED).flat()))
	for (const { address } of await lookup(host, { all: true }).catch(() => []))
		if (!names.has(address)) names.set(address, host);

const counts = new Map();
for (const record of records) {
	const phase = record.time < setupAt ? 'idle' : record.time < chatAt ? 'setup' : record.time < controlAt ? 'chat' : 'control';
	const key = JSON.stringify([phase, record.source, names.get(record.host) ?? record.host]);
	counts.set(key, (counts.get(key) ?? 0) + 1);
}
const connections = [...counts].map(([key, count]) => {
	const [phase, source, host] = JSON.parse(key);
	return { phase, source, host, count };
});
const remote = [
	...new Set(
		connections
			.filter(
				({ phase, host }) =>
					!/^(localhost|.+\.localhost|127(\.\d+){3}|::1)$/.test(host) &&
					!ALLOWED[phase]?.includes(host) &&
					!SYSTEM.includes(host)
			)
			.map(({ phase, host }) => `${phase}: ${host}`)
	),
];
const controls = {
	packaged: info.packaged,
	node: nodeControl,
	chromium: chromiumControl,
	awake: !asleep,
};
const passed = remote.length === 0 && controls.packaged && controls.node && controls.chromium && controls.awake;
const report = {
	version: info.version,
	platform: process.platform,
	arch: info.arch,
	date: new Date().toISOString(),
	idleMinutes,
	method:
		"Hosts recorded inside the app: Chromium's net log (--log-net-log) for windows, sessions and Electron's net module, and NODE_DEBUG=net for the main process's Node sockets. An address is recorded only for a connection made to it directly; one reached through a name lookup counts as that name. The address of an allowed host counts as that host. Programs the app starts are not observed.",
	flags: ['--user-data-dir', '--log-net-log', ...flags],
	steps: [
		`idle: first launch on a new data folder, then ${idleMinutes} minutes at the welcome screen with no input`,
		`setup: Get started, skip sign-in, install the Ollama plugin from the catalogue, continue past providers with a local model server on port ${PORT}, choose its model, continue past the permissions without asking for any, Finish; the main window then checks GitHub for updates`,
		'chat: one message to the local model, its reply, then 10 seconds',
		`control: one request from Electron's net module to the local model server, to show that the net log records`,
	],
	allowed: { ...ALLOWED, system: SYSTEM },
	connections,
	remote,
	controls,
	passed,
};
await mkdir('dist', { recursive: true });
await writeFile(path.join('dist', `network-${process.platform}.json`), JSON.stringify(report, null, '\t'));
console.table(connections);
console.log(JSON.stringify(report));
process.exit(passed ? 0 : 1);
