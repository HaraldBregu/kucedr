import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const mockRename = jest.fn();
jest.mock('node:fs', () => ({
	...jest.requireActual<object>('node:fs'),
	watch: () => {
		throw new Error('This folder cannot be watched.');
	},
}));
jest.mock('node:fs/promises', () => ({ ...jest.requireActual<object>('node:fs/promises'), rename: (...paths: unknown[]) => mockRename(...paths) }));
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));
jest.mock('../../../../src/main/mcp/mcp_server_test', () => ({ testMcpServer: jest.fn(async () => undefined) }));

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let root: string;
let data: string;

const modules = () => ({
	...(jest.requireActual<typeof import('../../../../src/main/settings_store')>('../../../../src/main/settings_store')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins')>('../../../../src/main/plugins')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins/uninstall')>('../../../../src/main/plugins/uninstall')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins/plugins_recover')>('../../../../src/main/plugins/plugins_recover')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins/plugins_watch')>('../../../../src/main/plugins/plugins_watch')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins/plugins_workers')>('../../../../src/main/plugins/plugins_workers')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_store')>('../../../../src/main/mcp/mcp_store')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_catalog_save')>('../../../../src/main/mcp/mcp_catalog_save')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_tool_permission')>('../../../../src/main/mcp/mcp_tool_permission')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_tool_permission_set')>('../../../../src/main/mcp/mcp_tool_permission_set')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_store_state')>('../../../../src/main/mcp/mcp_store_state')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_local_list')>('../../../../src/main/mcp/mcp_local_list')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_local_configure')>('../../../../src/main/mcp/mcp_local_configure')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_server_upsert')>('../../../../src/main/mcp/mcp_server_upsert')),
	...(jest.requireActual<typeof import('../../../../src/main/models')>('../../../../src/main/models')),
	...(jest.requireActual<typeof import('../../../../src/main/agent/tools/mcp/pool')>('../../../../src/main/agent/tools/mcp/pool')),
	...(jest.requireActual<typeof import('../../../../src/main/channels/store')>('../../../../src/main/channels/store')),
	...(jest.requireActual<typeof import('../../../../src/main/channels/running')>('../../../../src/main/channels/running')),
	...(jest.requireActual<typeof import('../../../../src/main/database/vector_keys')>('../../../../src/main/database/vector_keys')),
	...(jest.requireActual<typeof import('../../../../src/main/search/search_store')>('../../../../src/main/search/search_store')),
});
let app: ReturnType<typeof modules>;

const write = (file: string, value: unknown): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
};
const plugin = (id: string, version = '1.0.0', command = 'server'): string => {
	const folder = path.join(root, 'sources', `${id}-${version}`);
	write(path.join(folder, 'manifest.json'), {
		schemaVersion: 5,
		id,
		title: id,
		version,
		description: 'A plugin.',
		author: 'Someone',
		authentication: 'api-key',
		baseUrl: 'https://api.example.com/v1',
		settings: {
			inputSchema: { type: 'object', properties: { apiKey: { type: 'string', title: 'API key', format: 'password' } } },
		},
	});
	write(path.join(folder, 'models', 'chatty', 'manifest.json'), {
		id: 'chatty',
		name: 'Chatty',
		type: 'large-language-model',
		authentication: 'api-key',
		url: 'https://api.example.com/v1',
		location: 'remote',
		metadata: { promptAttachments: [], inputs: {}, documentationUrl: 'https://example.com' },
	});
	write(path.join(folder, 'mcp', `${id}-remote`, 'manifest.json'), {
		id: `${id}-remote`,
		name: 'Remote',
		description: 'A remote server.',
		authentication: 'none',
		scopes: [],
		url: 'https://mcp.example.com/mcp',
	});
	write(path.join(folder, 'mcp', `${id}-local`, 'mcp.json'), { name: 'Local', command, args: ['run'] });
	return folder;
};
const script = (folder: string, name: string): void => {
	write(path.join(folder, 'scripts', name, 'manifest.json'), {
		title: name,
		description: 'A vector database.',
		metadata: { version: '1.0.0', category: 'data', entry: 'index.mjs', instructions: 'instructions.md' },
	});
	write(path.join(folder, 'scripts', name, 'index.mjs'), '');
	write(path.join(folder, 'scripts', name, 'instructions.md'), 'Store vectors.');
};
const remote = (folder: string, id: string, url: string): void => {
	rmSync(path.join(folder, 'mcp', id), { recursive: true, force: true });
	write(path.join(folder, 'mcp', id, 'manifest.json'), { id, name: 'Remote', description: 'A remote server.', authentication: 'none', scopes: [], url });
};
const local = (folder: string, id: string): void => {
	rmSync(path.join(folder, 'mcp', id), { recursive: true, force: true });
	write(path.join(folder, 'mcp', id, 'mcp.json'), { name: 'Local', command: 'server', args: ['run'] });
};
const tools = ['send', 'read'].map((name) => ({ name, description: name, inputSchema: { type: 'object' as const, properties: {} } }));
const permissions = (id: string): unknown[] => {
	app.saveMcpToolCatalog(id, tools);
	return tools.map(({ name }) => app.getMcpToolPermission(id, name));
};
const update = (folder: string): Promise<unknown> => app.installPlugin(folder, { id: 'acme', version: '2.0.0' });
const servers = (): { remote: string[]; local: string[] } => ({
	remote: app.getMcpServersState().map((server) => server.id),
	local: app.listLocalMcpServers(path.join(data, 'mcp', 'servers')).servers.map((server) => server.id),
});
const settings = (): Record<string, Record<string, unknown>> =>
	JSON.parse(readFileSync(path.join(data, 'plugins', 'settings.json'), 'utf8'));

beforeEach(() => {
	mockRename.mockReset().mockImplementation(jest.requireActual<typeof import('node:fs/promises')>('node:fs/promises').rename);
	root = mkdtempSync(path.join(tmpdir(), 'kucedr-uninstall-'));
	data = path.join(root, 'data');
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	jest.isolateModules(() => {
		app = modules();
	});
});
afterEach(() => {
	if (previous === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previous;
	rmSync(root, { recursive: true, force: true });
});

it('turns a new plugin and its servers on, and every call of the local one asks', async () => {
	const installed = await app.installPlugin(plugin('acme'));

	expect(installed).toEqual(expect.objectContaining({ id: 'acme', enabled: true }));
	expect(app.loadModels().map((model) => model.id)).toContain('chatty');
	expect(servers()).toEqual({ remote: ['acme-remote'], local: ['acme-local'] });
	const [local] = app.listLocalMcpServers(path.join(data, 'mcp', 'servers')).servers;
	expect(local.data).toEqual(
		expect.objectContaining({ enabled: true, require_approval: 'always', cwd: path.join(data, 'plugins', 'acme', 'mcp', 'acme-local') })
	);
});

it('takes the provider key, the settings and the servers of an uninstalled plugin with it', async () => {
	await app.installPlugin(plugin('acme'));
	await app.installPlugin(plugin('other'));
	app.savePluginSettings('acme', { apiKey: 'acme-key' });
	app.savePluginSettings('other', { apiKey: 'other-key' });
	app.setProvider({ id: 'acme', name: 'acme', apiKey: 'typed-key', baseUrl: 'https://api.example.com/v1' });
	app.setProvider({ id: 'acme', name: 'acme', apiKey: 'database-key', baseUrl: 'https://api.example.com/v1' }, 'databases');
	expect(app.getProvider('acme')?.apiKey).toBe('acme-key');

	await app.uninstallPlugin('acme');
	app.refreshProviderCatalog();

	expect(existsSync(path.join(data, 'plugins', 'acme'))).toBe(false);
	expect(app.getProvider('acme')).toBeUndefined();
	expect(app.getProvider('acme', 'databases')).toBeUndefined();
	expect(readFileSync(path.join(data, 'providers', 'settings.json'), 'utf8')).not.toContain('acme');
	expect(servers()).toEqual({ remote: ['other-remote'], local: ['other-local'] });
	expect(Object.keys(settings().secrets)).toEqual(['other']);
	expect(settings().enabled).toEqual(['other']);
	expect(app.getProvider('other')?.apiKey).toBe('other-key');
});

it('forgets a plugin that was off, so installing it again starts it without a key', async () => {
	const source = plugin('acme');
	await app.installPlugin(source);
	app.savePluginSettings('acme', { apiKey: 'acme-key' });
	app.setPluginEnabled('acme', false);
	await app.uninstallPlugin('acme');

	expect(await app.installPlugin(source)).toEqual(expect.objectContaining({ enabled: true }));
	expect(app.pluginSettings('acme')).toEqual({});
});

it('keeps a server of the same name that the user pointed elsewhere', async () => {
	await app.installPlugin(plugin('acme'));
	app.upsertMcpServer('acme-remote', { type: 'http', url: 'https://mine.example.com/mcp', enabled: true });

	await app.uninstallPlugin('acme');

	expect(servers()).toEqual({ remote: ['acme-remote'], local: [] });
});

it('refuses to uninstall what is not installed or comes with the app', async () => {
	await expect(app.uninstallPlugin('acme')).rejects.toThrow('acme');
	await expect(app.uninstallPlugin('kucedr')).rejects.toThrow();
	expect(app.listPlugins().some((entry) => entry.id === 'kucedr' && entry.enabled)).toBe(true);
});

it('keeps the settings and what is off when a plugin updates, and starts its server in the new version', async () => {
	await app.installPlugin(plugin('acme'));
	app.savePluginSettings('acme', { apiKey: 'acme-key' });
	app.setPluginEnabled('acme', false);

	const updated = await app.installPlugin(plugin('acme', '2.0.0', 'new-server'), { id: 'acme', version: '2.0.0' });

	expect(updated).toEqual(expect.objectContaining({ version: '2.0.0', enabled: false }));
	expect(app.pluginSettings('acme')).toEqual({ apiKey: 'acme-key' });
	const [local] = app.listLocalMcpServers(path.join(data, 'mcp', 'servers')).servers;
	expect(local.data).toEqual(expect.objectContaining({ command: 'new-server', enabled: true }));
});

it('keeps the installed version when the update is not the one the catalogue named', async () => {
	await app.installPlugin(plugin('acme'));

	await expect(app.installPlugin(plugin('acme', '9.0.0'), { id: 'acme', version: '2.0.0' })).rejects.toThrow('9.0.0');
	await expect(app.installPlugin(plugin('other', '2.0.0'), { id: 'acme', version: '2.0.0' })).rejects.toThrow('other');

	expect(app.listPlugins().find((entry) => entry.id === 'acme')?.version).toBe('1.0.0');
	expect(app.listPlugins().some((entry) => entry.id === 'other')).toBe(false);
});

it('refuses a plugin that takes the name of one that comes with the app', async () => {
	await expect(app.installPlugin(plugin('kucedr', '9.0.0'))).rejects.toThrow('reserved');
	await expect(app.installPlugin(plugin('bootstrap', '9.0.0'))).rejects.toThrow('reserved');
	expect(existsSync(path.join(data, 'plugins', 'kucedr'))).toBe(false);
});

it('stops the channels and servers of a plugin while its folder is there, then switches its channels off and unlinks everyone', async () => {
	await app.installPlugin(plugin('acme'));
	await app.installPlugin(plugin('other'));
	const installed = path.join(data, 'plugins', 'acme');
	const chat = { enabled: true, links: { '1': { name: 'Owner', since: '', conversation: '1' } }, seen: [], session: 'chat', chats: { chat: '1' } };
	app.channelStore().set('channels', { acme: chat, 'acme:x1': { ...chat, plugin: 'acme', bot: 'ada' }, other: chat });
	const ended: [string, boolean][] = [];
	const end = (id: string) => (): void => void ended.push([id, existsSync(installed)]);
	for (const id of ['acme', 'acme:x1', 'other']) app.running.set(id, { state: 'ready', limit: 4000, attempt: 0, kill: end(id) });
	jest.spyOn(app.mcpPool, 'forget').mockImplementation((id) => end(id)());

	await app.uninstallPlugin('acme');

	expect(ended).toEqual([['acme', true], ['acme:x1', true], ['acme-remote', true], ['acme-local', true]]);
	expect([...app.running.keys()]).toEqual(['other']);
	expect(app.channelStore().get('channels')).toEqual({
		acme: { ...chat, enabled: false, links: {} },
		'acme:x1': { ...chat, plugin: 'acme', bot: 'ada', enabled: false, links: {} },
		other: chat,
	});
});

it('deletes the keys saved for the scripts of a plugin, but not one of a name another plugin uses', async () => {
	const [acme, other] = [plugin('acme'), plugin('other')];
	for (const name of ['acme-db', 'shared-db']) script(acme, name);
	script(other, 'shared-db');
	await app.installPlugin(acme);
	await app.installPlugin(other);
	for (const name of ['acme-db', 'shared-db', 'vector-db']) app.saveVectorScriptKey(name, `${name}-key`);

	await app.uninstallPlugin('acme');

	expect(app.vectorScriptKey('acme-db')).toBeUndefined();
	expect(app.vectorScriptKey('shared-db')).toBe('shared-db-key');
	expect(app.vectorScriptKey('vector-db')).toBe('vector-db-key');
});

it('deletes the search key version 1.2 kept for a plugin, and no other', async () => {
	await app.installPlugin(plugin('acme'));
	const saved = (id: string) => ({ id, name: id, apiKey: `${id}-key`, baseUrl: '' });
	app.setSearchProviders([saved('acme'), saved('brave')]);

	await app.uninstallPlugin('acme');

	expect(app.getSearchProviders().map(({ id }) => id)).toEqual(['brave']);
});

it.each(['manifest.json', 'models/chatty/manifest.json'])('refuses a plugin whose %s asks for the Kucedr account', async (file) => {
	const source = plugin('acme');
	const manifest = JSON.parse(readFileSync(path.join(source, file), 'utf8'));
	write(path.join(source, file), { ...manifest, authentication: 'account' });

	await expect(app.installPlugin(source)).rejects.toThrow('Only a plugin that comes with Kucedr');

	expect(existsSync(path.join(data, 'plugins', 'acme'))).toBe(false);
});

it('lists a plugin found on disk that asks for the Kucedr account with the reason, without its models, and uninstalls it', async () => {
	await app.installPlugin(plugin('acme'));
	const model = path.join(data, 'plugins', 'acme', 'models', 'chatty', 'manifest.json');
	write(model, { ...JSON.parse(readFileSync(model, 'utf8')), authentication: 'account' });
	app.refreshPlugins();
	app.refreshProviderCatalog();

	expect(app.listPlugins().find((entry) => entry.id === 'acme')).toMatchObject({ error: expect.stringContaining('Only a plugin that comes with Kucedr') });
	expect(app.loadModels().map(({ id }) => id)).not.toContain('chatty');
	await app.uninstallPlugin('acme');
	expect(app.listPlugins().some((entry) => entry.id === 'acme')).toBe(false);
	expect(app.listPlugins().find((entry) => entry.id === 'kucedr')).toMatchObject({ enabled: true });
});

it.each([
	['on the same host with its sign-in', 'https://mcp.example.com/v2/mcp', 'signed-in'],
	['on another host without its sign-in', 'https://mcp.example.net/mcp', undefined],
])('moves the saved remote server of an updated plugin to its new address %s, keeps it off and what is refused, and asks for the rest', async (_name, url, token) => {
	await app.installPlugin(plugin('acme'));
	app.upsertMcpServer('acme-remote', { type: 'http', url: 'https://mcp.example.com/mcp', enabled: false, token: 'signed-in', refresh_token: 'renew' });
	app.saveMcpToolCatalog('acme-remote', tools);
	app.setMcpToolPermission('acme-remote', 'send', 'deny');
	app.setMcpToolPermission('acme-remote', 'read', 'allow');
	const next = plugin('acme', '2.0.0');
	remote(next, 'acme-remote', url);

	await update(next);

	const [record] = app.getMcpServersState();
	expect(record).toMatchObject({ id: 'acme-remote', type: 'http', url, enabled: false });
	const { token: signedIn, refresh_token } = record as { token?: string; refresh_token?: string };
	expect([signedIn, refresh_token]).toEqual([token, token && 'renew']);
	expect(permissions('acme-remote')).toEqual(['deny', 'ask']);
	await app.uninstallPlugin('acme');
	expect(servers()).toEqual({ remote: [], local: [] });
});

it('fills the tenant of the saved server into its new address when a plugin updates', async () => {
	const address = (tenant: string, name: string): string => `https://agent365.svc.cloud.microsoft/agents/tenants/${tenant}/servers/${name}`;
	const tenant = '11111111-2222-4333-8444-555555555555';
	const [first, next] = [plugin('acme'), plugin('acme', '2.0.0')];
	remote(first, 'acme-remote', address('{tenantId}', 'mail'));
	remote(next, 'acme-remote', address('{tenantId}', 'mail-2'));
	await app.installPlugin(first);
	app.upsertMcpServer('acme-remote', { type: 'http', url: address(tenant, 'mail'), enabled: true, token: 'signed-in' });

	await update(next);

	expect(app.getMcpServersState()).toEqual([expect.objectContaining({ url: address(tenant, 'mail-2'), token: 'signed-in' })]);
});

it('leaves a server the user pointed elsewhere where it is when its plugin updates to another address or drops it', async () => {
	const mine = { type: 'http' as const, url: 'https://mine.example.com/mcp', enabled: true, token: 'mine' };
	await app.installPlugin(plugin('acme'));
	app.upsertMcpServer('acme-remote', mine);
	const next = plugin('acme', '2.0.0');
	remote(next, 'acme-remote', 'https://mcp.example.com/v2/mcp');

	await update(next);
	expect(app.getMcpServersState()).toEqual([expect.objectContaining(mine)]);

	rmSync(path.join(next, 'mcp', 'acme-remote'), { recursive: true });
	await update(next);
	expect(app.getMcpServersState()).toEqual([expect.objectContaining(mine)]);
});

it('deletes the saved servers an updated plugin no longer has, but not one another plugin has too', async () => {
	const other = plugin('other');
	remote(other, 'shared', 'https://shared.example.com/mcp');
	const first = plugin('acme');
	remote(first, 'shared', 'https://shared.example.com/mcp');
	await app.installPlugin(first);
	await app.installPlugin(other);
	expect(servers().remote.sort()).toEqual(['acme-remote', 'other-remote', 'shared']);
	const next = plugin('acme', '2.0.0');
	rmSync(path.join(next, 'mcp'), { recursive: true });

	await update(next);

	expect({ ...servers(), remote: servers().remote.sort() }).toEqual({ remote: ['other-remote', 'shared'], local: ['other-local'] });
});

it('takes no sign-in or values along when an update turns a remote server into a local one and back, and keeps what is off or refused', async () => {
	await app.installPlugin(plugin('acme'));
	app.upsertMcpServer('acme-remote', { type: 'http', url: 'https://mcp.example.com/mcp', enabled: false, token: 'signed-in' });
	const [saved] = app.listLocalMcpServers(path.join(data, 'mcp', 'servers')).servers;
	app.configureLocalMcpServer('acme-local', { ...saved.data, type: 'stdio', command: 'server', env: { KEY: 'secret' }, enabled: false });
	for (const id of ['acme-remote', 'acme-local']) {
		app.saveMcpToolCatalog(id, tools);
		app.setMcpToolPermission(id, 'send', 'deny');
	}
	const next = plugin('acme', '2.0.0');
	local(next, 'acme-remote');
	remote(next, 'acme-local', 'https://mcp.example.com/mcp');

	await update(next);

	expect(servers()).toEqual({ remote: ['acme-local'], local: ['acme-remote'] });
	const now = app.getMcpServers();
	expect(now['acme-local']).toMatchObject({ type: 'http', enabled: false });
	expect(now['acme-remote']).toMatchObject({ type: 'stdio', enabled: false });
	expect(JSON.stringify(now)).not.toMatch(/signed-in|secret/);
	expect([permissions('acme-local')[0], permissions('acme-remote')[0]]).toEqual(['deny', 'deny']);
});

it.each([
	['updated', (): Promise<unknown> => update(plugin('acme', '2.0.0'))],
	['removed', (): Promise<unknown> => app.uninstallPlugin('acme')],
])('waits until what runs in the folder of a plugin has ended before it is %s, and leaves other plugins alone', async (_name, change) => {
	await app.installPlugin(plugin('acme'));
	await app.installPlugin(plugin('acme-two'));
	const folder = (id: string): string => path.join(data, 'plugins', id);
	const version = (): string => JSON.parse(readFileSync(path.join(folder('acme'), 'manifest.json'), 'utf8')).version;
	const ended: [string, unknown][] = [];
	for (const id of ['acme', 'acme-two']) {
		const worker = {
			folder: path.join(folder(id), 'mcp'),
			stop: () => {
				if (!app.pluginWorkers.delete(worker)) return;
				const late = { ...worker, stop: () => undefined };
				app.pluginWorkers.add(late);
				setImmediate(() => {
					ended.push([id, version()]);
					app.pluginWorkers.delete(late);
				});
			},
		};
		app.pluginWorkers.add(worker);
	}

	await change();

	expect(ended).toEqual([['acme', '1.0.0']]);
	expect([...app.pluginWorkers].map((worker) => worker.folder)).toEqual([path.join(folder('acme-two'), 'mcp')]);
});

it('switches a plugin off before it stops what runs there, so nothing starts in its folder again', async () => {
	await app.installPlugin(plugin('acme'));
	let enabled: unknown;
	app.running.set('acme', { state: 'ready', limit: 4000, attempt: 0, kill: () => (enabled = settings().enabled) });

	await app.uninstallPlugin('acme');

	app.running.clear();
	expect(enabled).toBeDefined();
	expect(enabled).not.toContain('acme');
});

it.each([
	['after an update', 'acme'],
	['after an update that failed', 'other'],
])('starts the channels of a plugin again %s, also where its folder cannot be watched', async (_name, id) => {
	await app.installPlugin(plugin('acme'));
	const reloaded = new Promise<void>((resolve) => app.watchPlugins(resolve));

	await update(plugin(id, '2.0.0')).catch(() => undefined);

	await expect(reloaded).resolves.toBeUndefined();
});

it('keeps the old version of a plugin when an update can neither be put in place nor taken back, and puts it back at the next start', async () => {
	await app.installPlugin(plugin('acme'));
	const installed = path.join(data, 'plugins', 'acme');
	const { rename } = jest.requireActual<typeof import('node:fs/promises')>('node:fs/promises');
	mockRename.mockImplementation((from: string, to: string) => (to === installed ? Promise.reject(new Error('EPERM')) : rename(from, to)));

	await expect(update(plugin('acme', '2.0.0'))).rejects.toThrow('EPERM');
	expect(existsSync(installed)).toBe(false);
	app.recoverPluginInstalls();
	app.refreshPlugins();

	expect(app.listPlugins().find((entry) => entry.id === 'acme')).toMatchObject({ version: '1.0.0', enabled: true });
});
