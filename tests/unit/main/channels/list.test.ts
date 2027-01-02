import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { botStore } from '../../../../src/main/bots/store';
import { addChannel } from '../../../../src/main/channels/add';
import { listChannels } from '../../../../src/main/channels/list';
import { readChannel } from '../../../../src/main/channels/read';
import { channelRecord } from '../../../../src/main/channels/record';
import { removeChannel } from '../../../../src/main/channels/remove';
import { running } from '../../../../src/main/channels/running';
import { channelSession } from '../../../../src/main/channels/session';
import { channelsState } from '../../../../src/main/channels/state';
import { channelStore } from '../../../../src/main/channels/store';
import { savePluginSettings } from '../../../../src/main/plugins/plugins_save_settings';
import { refreshPlugins } from '../../../../src/main/plugins/plugins_scan';
import { pluginsStore } from '../../../../src/main/plugins/plugins_store';
import { channelManifest, installChannel } from './plugin';

jest.mock('electron-store', () => {
	const { default: Store } = jest.requireActual<typeof import('../../../mocks/electron-store')>('../../../mocks/electron-store');
	return {
		__esModule: true,
		default: class extends Store {
			override set(key: never, value?: never): void {
				if (typeof key === 'object') for (const [name, item] of Object.entries(key)) super.set(name, item);
				else super.set(key, value);
			}
		},
	};
});

const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
let data: string;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-channels-')));
	data = path.join(folder, 'data');
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	installChannel(data, 'phone');
	pluginsStore.set('enabled', ['phone', 'broken']);
	pluginsStore.set('settings', {});
	pluginsStore.set('secrets', {});
	channelStore().set('channels', {});
	botStore().set('bots', []);
	running.clear();
	refreshPlugins();
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	refreshPlugins();
	rmSync(folder, { recursive: true, force: true });
});

const ids = (): string[] => listChannels().map((channel) => channel.id);

it('lists the channel of a plugin and the ones added to it, each with settings of its own', () => {
	const added = addChannel('phone');
	expect(added).toMatch(/^phone:[0-9a-f]{8}$/);
	expect(ids()).toEqual(['phone', added]);
	savePluginSettings('phone', { token: 'first-token' });
	savePluginSettings(added, { token: 'second-token' });
	expect(pluginsStore.get('secrets')).toEqual({
		phone: { token: Buffer.from('first-token').toString('base64') },
		[added]: { token: Buffer.from('second-token').toString('base64') },
	});
	expect(() => addChannel('nothing')).toThrow('Unknown channel.');
	installChannel(data, 'broken');
	refreshPlugins();
	expect(ids().sort()).toEqual(['broken', 'phone', added]);
});

it('leaves out the channels of a plugin that is switched off and of one whose manifest cannot be read', () => {
	addChannel('phone');
	installChannel(data, 'broken', { ...channelManifest, entry: '../outside.mjs' });
	refreshPlugins();
	expect(ids()).toHaveLength(2);
	pluginsStore.set('enabled', ['broken']);
	expect(ids()).toEqual([]);
});

it.each([
	['an entry outside the channel folder', { entry: '../index.mjs' }, 'entry must be a relative path'],
	['an absolute entry', { entry: '/index.mjs' }, 'entry must be a relative path'],
	['an entry with backslashes', { entry: 'lib\\..\\..\\index.mjs' }, 'entry must be a relative path'],
	['an entry that is not there', { entry: 'other.mjs' }, 'does not exist'],
	['an entry that is a folder', { entry: 'lib' }, 'does not exist'],
	['a help page that is not https', { setup: 'http://phone.example' }, 'channels/manifest.json'],
	['no hosts', { hosts: [] }, 'channels/manifest.json'],
	['a field it does not know', { command: 'rm' }, 'channels/manifest.json'],
	['a setting that is not text', { settings: { inputSchema: { type: 'object', properties: { token: { type: 'number', title: 'Token' } } } } }, 'channels/manifest.json'],
])('refuses a manifest with %s', (_name, change, message) => {
	const directory = installChannel(data, 'phone', { ...channelManifest, ...change });
	mkdirSync(path.join(directory, 'lib'), { recursive: true });
	expect(() => readChannel(directory)).toThrow(message);
	writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(channelManifest));
	expect(readChannel(directory).title).toBe('Phone');
});

it('removes an added channel with its settings and links, and keeps its chats as chats of a phone', () => {
	const added = addChannel('phone');
	savePluginSettings('phone', { token: 'first-token' });
	savePluginSettings(added, { token: 'second-token', name: 'Second' });
	channelRecord(added, (record) => {
		record.enabled = true;
		record.links = { '1': { name: 'Owner', since: '' } };
		record.chats = { 'a-chat': '1' };
	});
	const kill = jest.fn();
	running.set(added, { state: 'ready', limit: 4000, attempt: 0, kill });

	expect(removeChannel(added)).toEqual(['a-chat']);
	expect(kill).toHaveBeenCalledTimes(1);
	expect(running.has(added)).toBe(false);
	expect(ids()).toEqual(['phone']);
	expect(pluginsStore.get('secrets')).toEqual({ phone: { token: expect.any(String) } });
	expect(pluginsStore.get('settings')).toEqual({ phone: {} });
	expect(channelRecord(added).enabled).toBe(false);
	expect(channelRecord(added).links).toEqual({});
	expect(channelSession('a-chat')).toEqual({ id: added, conversation: '1' });
	expect(() => removeChannel('phone')).toThrow('Only an added channel can be removed.');
	expect(ids()).toEqual(['phone']);
});

it('shows what is set and never the value, the last account while off, and a bot only while it is there', () => {
	const added = addChannel('phone');
	savePluginSettings(added, { token: 'a-very-secret-token', name: 'Second' });
	botStore().set('bots', [{ id: 'ada', name: 'Ada', description: '', createdAt: '' } as never]);
	channelRecord(added, (record) => {
		record.account = '@second';
		record.bot = 'ada';
		record.links = { '1': { name: 'Owner', since: 'today', conversation: 'g1' } };
		record.without = ['bash'];
		record.skills = [];
		record.mcp = [];
		record.model = { providerId: 'openai', modelId: 'gpt' };
	});
	channelRecord('phone', (record) => {
		record.bot = 'ada';
	});
	const state = channelsState();
	expect(JSON.stringify(state)).not.toMatch(/a-very-secret-token|"Second"/);
	expect(state.bots).toEqual([{ id: 'ada', name: 'Ada', workspace: 'Personal' }]);
	const [first, second] = state.channels;
	expect(first).toMatchObject({ id: 'phone', state: 'off', enabled: false, settings: [{ key: 'token', secret: true, required: true, set: false }, { key: 'name', secret: false, required: false, set: false }] });
	expect(first).not.toHaveProperty('bot');
	expect(second).toMatchObject({
		id: added,
		plugin: 'phone',
		account: '@second',
		bot: { id: 'ada', name: 'Ada' },
		links: [{ sender: '1', name: 'Owner', since: 'today' }],
		settings: [{ key: 'token', set: true }, { key: 'name', set: true }],
		picks: { without: ['bash'], skills: [], mcp: [], model: { providerId: 'openai', modelId: 'gpt' } },
	});
	expect(first!.picks).toEqual({});
	botStore().set('bots', [{ id: 'ada', name: 'Ada', description: '', createdAt: '', workspace: '11111111-1111-4111-8111-111111111111' } as never]);
	expect(channelsState().bots).toEqual([]);
	botStore().set('bots', []);
	expect(channelsState().channels[1]).not.toHaveProperty('bot');
});
