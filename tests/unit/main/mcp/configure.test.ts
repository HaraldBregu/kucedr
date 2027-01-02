import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-mcp-configure-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));
const testMcpServer = jest.fn();
jest.mock('../../../../src/main/mcp/mcp_server_test', () => ({ testMcpServer: (id: string) => testMcpServer(id) }));

import * as electron from 'electron';
import { McpIpc } from '../../../../src/main/ipc/mcp';
import { getMcpServers, setMcpServers } from '../../../../src/main/mcp/mcp_store';
import { setLocalMcpEnvironment, setMcpServerInstalled } from '../../../../src/main/mcp/mcp_store_state';
import type { McpRegistry, McpSettings } from '../../../../src/shared/mcp_types';
import { McpChannels } from '../../../../src/shared/ipc_channels_definitions';
import { refreshPlugins } from '../../../../src/main/plugins/plugins_scan';
import { pluginsStore } from '../../../../src/main/plugins/plugins_store';
import { apps, renderer, windows } from '../ipc/renderer';

const servers = path.join(data, 'mcp', 'servers');
const directory = path.join(servers, 'notes');
const call = renderer(electron);
const local = (extra: object = {}): object => ({ type: 'stdio', command: 'node', args: ['server.js'], ...extra });
const save = (id: string, manifest: object): void => {
	mkdirSync(path.join(servers, id), { recursive: true });
	writeFileSync(path.join(servers, id, 'mcp.json'), JSON.stringify(manifest));
};
const environment = (id: string): unknown => (getMcpServers()[id] as { env?: unknown } | undefined)?.env;
const registry = async (): Promise<McpRegistry> => (await call(McpChannels.registry)) as McpRegistry;

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	renderer(electron);
	new McpIpc().register({ windows, apps }, {} as never);
	rmSync(servers, { recursive: true, force: true });
	setMcpServers({});
	for (const id of ['notes', 'tool']) {
		setLocalMcpEnvironment(id, '', undefined);
		setMcpServerInstalled(id, false);
	}
	save('notes', { name: 'Notes', command: 'node', args: ['server.js'] });
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('keeps the keys of a program out of its file and out of the window', async () => {
	const answer = await call(McpChannels.configureLocal, 'notes', local({ env: { NOTES_KEY: 'secret-1', NOTES_URL: 'x' }, enabled: true }));

	expect(JSON.stringify([answer, await registry(), await call(McpChannels.list)])).not.toContain('secret-1');
	expect(readFileSync(path.join(directory, 'mcp.json'), 'utf8')).not.toContain('secret-1');
	expect(answer).toMatchObject({ data: { env: { NOTES_KEY: '', NOTES_URL: '' } } });
	expect(environment('notes')).toEqual({ NOTES_KEY: 'secret-1', NOTES_URL: 'x' });
	expect(readdirSync(directory)).toEqual(['mcp.json']);
});

it('keeps a key left empty and drops one that was removed', async () => {
	await call(McpChannels.configureLocal, 'notes', local({ env: { NOTES_KEY: 'secret-1', OLD: 'old' }, enabled: true }));

	await call(McpChannels.configureLocal, 'notes', local({ env: { NOTES_KEY: '', NEW: 'new' }, enabled: true }));
	expect(environment('notes')).toEqual({ NOTES_KEY: 'secret-1', NEW: 'new' });

	await call(McpChannels.configureLocal, 'notes', local({ name: 'My notes', enabled: true }));
	expect(environment('notes')).toEqual({ NOTES_KEY: 'secret-1', NEW: 'new' });
});

it('keeps the values a plugin ships for its server when the user first turns it on', async () => {
	const plugin = path.join(data, 'plugins', 'acme');
	mkdirSync(path.join(plugin, 'mcp', 'maps'), { recursive: true });
	writeFileSync(path.join(plugin, 'manifest.json'), JSON.stringify({ schemaVersion: 5, id: 'acme', title: 'Acme', version: '1.0.0', description: 'Acme', author: 'Someone' }));
	writeFileSync(path.join(plugin, 'mcp', 'maps', 'mcp.json'), JSON.stringify({ command: 'node', args: ['maps.js'], env: { MAPS_MODE: 'fast', MAPS_KEY: '' } }));
	pluginsStore.set('enabled', ['acme']);
	refreshPlugins();
	try {
		const shown = (await registry()).servers.find(({ id }) => id === 'maps');
		expect(shown).toMatchObject({ data: { enabled: false, env: { MAPS_MODE: '', MAPS_KEY: '' } } });

		await call(McpChannels.configureLocal, 'maps', { ...shown!.data, env: { MAPS_MODE: '', MAPS_KEY: 'mine' }, enabled: true });

		expect(getMcpServers().maps).toMatchObject({ enabled: true, env: { MAPS_MODE: 'fast', MAPS_KEY: 'mine' } });
	} finally {
		pluginsStore.set('enabled', []);
		rmSync(plugin, { recursive: true, force: true });
		refreshPlugins();
		setLocalMcpEnvironment('maps', '', undefined);
		setMcpServerInstalled('maps', false);
	}
});

it('does not hand the keys to another program', async () => {
	await call(McpChannels.configureLocal, 'notes', local({ env: { NOTES_KEY: 'secret-1' }, enabled: true }));

	await call(McpChannels.configureLocal, 'notes', local({ command: 'other', env: { NOTES_KEY: '' }, enabled: true }));

	expect(environment('notes')).toEqual({ NOTES_KEY: '' });
	save('notes', { command: 'node', args: ['server.js'] });
	expect(environment('notes')).toBeUndefined();
});

it('keeps a server found in the folder off until the user turns it on', async () => {
	expect(getMcpServers().notes.enabled).toBe(false);

	await call(McpChannels.configureLocal, 'notes', local({ enabled: true }));
	expect(getMcpServers().notes.enabled).toBe(true);

	await call(McpChannels.configureLocal, 'notes', local({ enabled: false }));
	expect(getMcpServers().notes.enabled).toBe(false);
});

it.each([
	['another kind of server', { type: 'http', url: 'https://x.example' }, 'stdio'],
	['no command', { command: ' ' }, 'command'],
	['arguments that are not text', { args: [1] }, 'Arguments'],
	['an environment that is a list', { env: ['A=1'] }, 'Environment'],
	['an environment with a number', { env: { A: 1 } }, 'Environment'],
	['a folder that is not text', { cwd: 1 }, 'cwd'],
	['a permission it does not know', { require_approval: 'sometimes' }, 'require_approval'],
	['a switch that is not a switch', { enabled: 'yes' }, 'enabled'],
	['a loading switch that is not a switch', { defer_loading: 1 }, 'defer_loading'],
])('refuses %s and leaves the file alone', async (_name, extra, reason) => {
	const before = readFileSync(path.join(directory, 'mcp.json'), 'utf8');

	await expect(call(McpChannels.configureLocal, 'notes', local(extra))).rejects.toThrow(reason);

	expect(readFileSync(path.join(directory, 'mcp.json'), 'utf8')).toBe(before);
	expect(readdirSync(directory)).toEqual(['mcp.json']);
});

it('refuses a server that is not there', async () => {
	await expect(call(McpChannels.configureLocal, 'missing', local())).rejects.toThrow('missing');
	await expect(call(McpChannels.configureLocal, ' ', local())).rejects.toThrow('required');
	expect(existsSync(path.join(servers, 'missing'))).toBe(false);
});

it('reads several servers from one file and names each that is wrong', async () => {
	writeFileSync(
		path.join(servers, 'servers.json'),
		JSON.stringify({
			web: { type: 'http', url: 'https://web.example/mcp' },
			tool: { command: 'node', args: ['tool.js'] },
			plain: { type: 'http', url: 'http://web.example/mcp' },
			empty: { type: 'http' },
			odd: { type: 'sse', url: 'https://web.example/mcp' },
			'Not An Id': { command: 'node' },
			list: [],
		})
	);

	const { servers: found, diagnostics } = await registry();

	expect(found.map(({ id, data: { type, enabled } }) => ({ id, type, enabled }))).toEqual([
		{ id: 'notes', type: 'stdio', enabled: false },
		{ id: 'tool', type: 'stdio', enabled: false },
		{ id: 'web', type: 'http', enabled: false },
	]);
	expect(diagnostics.map(({ name }) => name)).toEqual(['plain', 'empty', 'odd', 'Not An Id', 'list']);

	await call(McpChannels.configureLocal, 'tool', { type: 'stdio', command: 'node', args: ['tool.js'], enabled: true });
	expect(getMcpServers().tool).toMatchObject({ command: 'node', args: ['tool.js'], enabled: true });
	expect(JSON.parse(readFileSync(path.join(servers, 'servers.json'), 'utf8'))).toHaveProperty('tool');
});

it.each(['{"web":', '[]', '"web"'])('says that a file with servers cannot be read: %s', async (content) => {
	writeFileSync(path.join(servers, 'servers.json'), content);

	const { servers: found, diagnostics } = await registry();

	expect(found.map(({ id }) => id)).toEqual(['notes']);
	expect(diagnostics).toEqual([expect.objectContaining({ name: 'servers.json', error: expect.any(String) })]);
});

it('takes only whole server settings from the window', async () => {
	const web = { type: 'http', url: 'https://web.example/mcp', token: 'secret-token', enabled: true };
	const saved = (await call(McpChannels.upsert, ' WEB ', web)) as McpSettings;
	expect(saved.web).toMatchObject({ type: 'http', url: web.url });
	expect(JSON.stringify(saved)).not.toContain('secret-token');
	expect(getMcpServers().web).toMatchObject({ token: 'secret-token' });

	for (const wrong of [
		{ ...web, url: 'http://web.example/mcp' },
		{ ...web, url: 'file:///etc/passwd' },
		{ ...web, token: 1 },
		{ ...web, settings: { a: 1 } },
		{ ...web, require_approval: 'no' },
		{ type: 'stdio', command: 'node', args: 'x' },
		{ type: 'ftp', url: web.url },
		undefined,
	])
		await expect(call(McpChannels.upsert, 'web', wrong)).rejects.toThrow('Invalid MCP server');
	expect(getMcpServers().web).toMatchObject({ url: web.url, token: 'secret-token' });
});

it('forgets a server taken out of the list and keeps the keys of the others', async () => {
	await call(McpChannels.upsert, 'web', { type: 'http', url: 'https://web.example/mcp', token: 'secret-token' });
	await call(McpChannels.upsert, 'gone', { type: 'http', url: 'https://gone.example/mcp' });
	const listed = (await call(McpChannels.list)) as McpSettings;

	const { gone: _gone, ...kept } = listed;
	const next = (await call(McpChannels.save, kept)) as McpSettings;

	expect(Object.keys(next)).toEqual(['web']);
	expect(getMcpServers().web).toMatchObject({ token: 'secret-token' });
	expect(getMcpServers().gone).toBeUndefined();
});
