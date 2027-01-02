import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import { apps, renderer, windows } from './renderer';
import { ProviderChannels } from '../../../../src/shared/ipc_channels_definitions';

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;

const modules = () => {
	const electron = jest.requireActual<typeof import('electron')>('electron');
	const { ProviderStoreIpc } = jest.requireActual<typeof import('../../../../src/main/ipc/provider')>('../../../../src/main/ipc/provider');
	new ProviderStoreIpc().register({ windows, apps, logger: { info: () => undefined } }, { broadcast: jest.fn() } as never);
	return {
		electron,
		call: renderer(electron),
		...(jest.requireActual<typeof import('../../../../src/main/settings_store')>('../../../../src/main/settings_store')),
		...(jest.requireActual<typeof import('../../../../src/main/plugins')>('../../../../src/main/plugins')),
	};
};
let app: ReturnType<typeof modules>;
const write = (file: string, value: unknown): void => {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify(value));
};
const stored = (): string =>
	readFileSync(path.join(data, 'providers', 'settings.json'), 'utf8') +
	readFileSync(path.join(data, 'plugins', 'settings.json'), 'utf8');
const sealed = (key: string): string => Buffer.from(key).toString('base64');

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	data = mkdtempSync(path.join(tmpdir(), 'kucedr-provider-keys-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	const plugin = path.join(data, 'plugins', 'acme');
	write(path.join(plugin, 'manifest.json'), {
		schemaVersion: 5,
		id: 'acme',
		title: 'Acme',
		version: '1.0.0',
		description: 'A provider.',
		author: 'Someone',
		authentication: 'api-key',
		baseUrl: 'https://api.acme.example/v1',
		modelsUrl: 'https://api.acme.example/v1/models',
		settings: {
			inputSchema: {
				type: 'object',
				properties: {
					apiKey: { type: 'string', title: 'API key', format: 'password' },
					baseUrl: { type: 'string', title: 'Base URL' },
				},
			},
		},
	});
	write(path.join(plugin, 'models', 'chatty', 'manifest.json'), {
		id: 'chatty',
		name: 'Chatty',
		type: 'large-language-model',
		authentication: 'api-key',
		url: 'https://api.acme.example/v1',
		location: 'remote',
		metadata: { promptAttachments: [], inputs: {}, documentationUrl: 'https://acme.example' },
	});
	write(path.join(data, 'plugins', 'settings.json'), { enabled: ['acme'] });
	jest.isolateModules(() => {
		app = modules();
	});
});
afterEach(() => {
	jest.restoreAllMocks();
	if (previous === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previous;
	rmSync(data, { recursive: true, force: true });
});

it('replaces the key of the plugin page with one entered for the provider', async () => {
	app.savePluginSettings('acme', { apiKey: 'old-plugin-key' });

	const saved = await app.call(ProviderChannels.set, { kind: 'models', id: 'acme', apiKey: ' new-provider-key ' });

	expect(saved).toEqual(expect.objectContaining({ id: 'acme', saved: true }));
	expect(JSON.stringify(saved)).not.toContain('new-provider-key');
	expect(app.getProvider('acme')?.apiKey).toBe('new-provider-key');
	expect(app.pluginSettings('acme').apiKey).toBe('new-provider-key');
	expect(stored()).not.toContain(sealed('old-plugin-key'));
});

it('removes both keys of a provider on a reset', async () => {
	app.setProvider({ id: 'acme', name: 'Acme', apiKey: 'typed-key', baseUrl: 'https://api.acme.example/v1' });
	app.savePluginSettings('acme', { apiKey: 'plugin-key' });

	await app.call(ProviderChannels.remove, 'acme', 'models');

	expect(app.getProvider('acme')).toBeUndefined();
	expect(app.pluginSettings('acme')).toEqual({});
	for (const key of ['typed-key', 'plugin-key']) expect(stored()).not.toContain(sealed(key));
});

it('asks for the key again before it is sent to another address', async () => {
	await app.call(ProviderChannels.set, { kind: 'models', id: 'acme', apiKey: 'acme-key' });

	await expect(
		app.call(ProviderChannels.set, { kind: 'models', id: 'acme', baseUrl: 'https://elsewhere.example/v1' })
	).rejects.toThrow('key');
	expect(app.getResolvedProvider('acme')).toEqual(
		expect.objectContaining({ apiKey: 'acme-key', baseURL: 'https://api.acme.example/v1' })
	);

	await app.call(ProviderChannels.set, {
		kind: 'models',
		id: 'acme',
		apiKey: 'elsewhere-key',
		baseUrl: 'https://elsewhere.example/v1/',
	});
	expect(app.getResolvedProvider('acme')).toEqual(
		expect.objectContaining({ apiKey: 'elsewhere-key', baseURL: 'https://elsewhere.example/v1' })
	);
});

it('refuses to send a key without encryption outside the local network, and asks inside it', async () => {
	const ask = app.electron.dialog.showMessageBox as unknown as jest.Mock;
	const input = { kind: 'models', id: 'acme', apiKey: 'acme-key' };

	await expect(app.call(ProviderChannels.set, { ...input, baseUrl: 'http://api.example.com/v1' })).rejects.toThrow('https://');
	expect(ask).not.toHaveBeenCalled();

	ask.mockResolvedValue({ response: 0 });
	expect(await app.call(ProviderChannels.set, { ...input, baseUrl: 'http://192.168.1.20:8080/v1' })).toBeUndefined();
	expect(ask).toHaveBeenCalledTimes(1);
	expect(app.getProvider('acme')).toBeUndefined();

	ask.mockResolvedValue({ response: 1 });
	await app.call(ProviderChannels.set, { ...input, baseUrl: 'http://192.168.1.20:8080/v1' });
	expect(app.getResolvedProvider('acme')).toEqual(
		expect.objectContaining({ apiKey: 'acme-key', baseURL: 'http://192.168.1.20:8080/v1' })
	);
	expect(ask).toHaveBeenCalledTimes(2);
});

it('asks for the models of a provider with its own key, keeps the list and asks again only when told to', async () => {
	await app.call(ProviderChannels.set, { kind: 'models', id: 'acme', apiKey: 'acme-key' });
	const ask = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ data: [{ id: 'big', context_length: 1000 }, { id: ' ' }, { id: 'painter', architecture: { output_modalities: ['image'] } }] })));

	const models = (await app.call(ProviderChannels.listModels, 'acme')) as { id: string }[];
	expect(models.map(({ id }) => id)).toEqual(['big']);
	expect(ask).toHaveBeenCalledWith('https://api.acme.example/v1/models', expect.objectContaining({ headers: { Authorization: 'Bearer acme-key' } }));
	await expect(app.call(ProviderChannels.listModels, 'acme')).resolves.toEqual(models);
	expect(ask).toHaveBeenCalledTimes(1);
	await app.call(ProviderChannels.listModels, 'acme', true);
	expect(ask).toHaveBeenCalledTimes(2);
	expect(readFileSync(path.join(data, 'cache', 'models', 'acme.json'), 'utf8')).not.toContain('acme-key');
});

it('leaves a provider alone for an hour after its list failed, unless it gets another key', async () => {
	const ask = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('busy', { status: 503 }));
	const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);

	await expect(app.call(ProviderChannels.listModels, 'acme')).rejects.toThrow('503');
	await expect(app.call(ProviderChannels.listModels, 'acme')).resolves.toEqual([]);
	expect(ask).toHaveBeenCalledTimes(1);
	await app.call(ProviderChannels.set, { kind: 'models', id: 'acme', apiKey: 'other-key' });
	await expect(app.call(ProviderChannels.listModels, 'acme')).rejects.toThrow('503');
	expect(ask).toHaveBeenLastCalledWith('https://api.acme.example/v1/models', expect.objectContaining({ headers: { Authorization: 'Bearer other-key' } }));
	await expect(app.call(ProviderChannels.listModels, 'acme')).resolves.toEqual([]);
	expect(ask).toHaveBeenCalledTimes(2);
	now.mockReturnValue(1_800_000_000_000 + 60 * 60 * 1000);
	await expect(app.call(ProviderChannels.listModels, 'acme')).rejects.toThrow('503');
	await expect(app.call(ProviderChannels.listModels, '../../settings/bots')).rejects.toThrow('identifier');
});
