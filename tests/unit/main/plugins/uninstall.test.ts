import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

jest.mock('electron-store', () => jest.requireActual('../shared/conf'));
jest.mock('../../../../src/main/mcp/mcp_server_test', () => ({ testMcpServer: jest.fn(async () => undefined) }));

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let root: string;
let data: string;

const modules = () => ({
	...(jest.requireActual<typeof import('../../../../src/main/settings_store')>('../../../../src/main/settings_store')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins')>('../../../../src/main/plugins')),
	...(jest.requireActual<typeof import('../../../../src/main/plugins/uninstall')>('../../../../src/main/plugins/uninstall')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_store_state')>('../../../../src/main/mcp/mcp_store_state')),
	...(jest.requireActual<typeof import('../../../../src/main/mcp/mcp_local_list')>('../../../../src/main/mcp/mcp_local_list')),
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
const servers = (): { remote: string[]; local: string[] } => ({
	remote: app.getMcpServersState().map((server) => server.id),
	local: app.listLocalMcpServers(path.join(data, 'mcp', 'servers')).servers.map((server) => server.id),
});
const settings = (): Record<string, Record<string, unknown>> =>
	JSON.parse(readFileSync(path.join(data, 'plugins', 'settings.json'), 'utf8'));

beforeEach(() => {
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
