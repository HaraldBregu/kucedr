import { EventEmitter } from 'node:events';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { utilityProcess } from 'electron';
import { channelRecord } from '../../../../src/main/channels/record';
import { running } from '../../../../src/main/channels/running';
import { channelStore } from '../../../../src/main/channels/store';
import { stopChannel } from '../../../../src/main/channels/stop';
import { syncChannels } from '../../../../src/main/channels/sync';
import { refreshPlugins } from '../../../../src/main/plugins/plugins_scan';
import { pluginsStore } from '../../../../src/main/plugins/plugins_store';
import { pluginWorkers } from '../../../../src/main/plugins/plugins_workers';
import { channelManifest, installChannel } from './plugin';

jest.mock('electron', () => ({
	...jest.requireActual<object>('../../../mocks/electron'),
	utilityProcess: { fork: jest.fn() },
}));

class Script extends EventEmitter {
	postMessage = jest.fn();
	kill = jest.fn();
	sent(type: string): unknown[] {
		return this.postMessage.mock.calls.map(([command]) => command).filter((command) => command.type === type);
	}
}

const root = process.env.KUCEDR_E2E_DATA_ROOT;
const agent = { run: jest.fn(async (): Promise<unknown> => 'done'), stop: jest.fn(() => false) };
const fork = jest.mocked(utilityProcess.fork);
let folder: string;
let data: string;
let scripts: Script[];

const token = (value: string): string => Buffer.from(value).toString('base64');
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
	jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-start-')));
	data = path.join(folder, 'data');
	process.env.KUCEDR_E2E_DATA_ROOT = data;
	installChannel(data, 'phone');
	pluginsStore.set('enabled', ['phone']);
	pluginsStore.set('secrets', { phone: { token: token('bot-token') } });
	channelStore().set('channels', { phone: { enabled: true, links: { '1': { name: 'Owner', since: '', conversation: 'g1' } }, seen: [] } });
	refreshPlugins();
	scripts = [];
	fork.mockImplementation(() => {
		const script = new Script();
		scripts.push(script);
		return script as never;
	});
	agent.run.mockResolvedValue('done');
	agent.stop.mockReturnValue(false);
});

afterEach(() => {
	for (const id of [...running.keys()]) stopChannel(id);
	jest.useRealTimers();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	refreshPlugins();
	rmSync(folder, { recursive: true, force: true });
});

it('starts the script of a channel in its own folder with its settings and without the secrets of the environment', () => {
	process.env.OPENAI_API_KEY = 'not-for-plugins';
	try {
		syncChannels(agent);
		expect(JSON.stringify(fork.mock.calls[0]![2]!.env)).not.toContain('not-for-plugins');
	} finally {
		delete process.env.OPENAI_API_KEY;
	}
	const directory = path.join(data, 'plugins', 'phone', 'channels');
	expect(fork).toHaveBeenCalledTimes(1);
	const [entry, , options] = fork.mock.calls[0]!;
	expect(entry).toBe(path.join(directory, 'index.mjs'));
	expect(options!.cwd).toBe(directory);
	expect(scripts[0]!.postMessage).toHaveBeenCalledWith({ type: 'start', settings: { token: 'bot-token' } });
	expect(running.get('phone')!.state).toBe('starting');
	syncChannels(agent);
	expect(fork).toHaveBeenCalledTimes(1);
});

it('splits what it sends at the length the chat app accepts', () => {
	installChannel(data, 'phone', { ...channelManifest, limits: { text: 1500 } });
	syncChannels(agent);
	expect(running.get('phone')!.limit).toBe(1500);
});

it('starts nothing while a needed setting is missing and says which', () => {
	pluginsStore.set('secrets', {});
	syncChannels(agent);
	expect(fork).not.toHaveBeenCalled();
	expect(running.get('phone')).toMatchObject({ state: 'error', error: 'Set "Bot token" first.' });
});

it('keeps the account once connected, shows an invite only when it is an https page, and gives linked people the menu', () => {
	syncChannels(agent);
	scripts[0]!.emit('message', { type: 'ready', account: '@kucedr', invite: 'javascript:alert(1)' });
	expect(running.get('phone')).toMatchObject({ state: 'ready', account: '@kucedr' });
	expect(running.get('phone')!.invite).toBeUndefined();
	expect(channelRecord('phone').account).toBe('@kucedr');
	expect(scripts[0]!.sent('menu')).toEqual([
		{ type: 'menu', conversation: 'g1', commands: ['new', 'stop', 'help'].map((command) => ({ command, description: expect.any(String) })) },
	]);
	scripts[0]!.emit('message', { type: 'ready', invite: 'https://phone.example/invite' });
	expect(running.get('phone')!.invite).toBe('https://phone.example/invite');
});

it('takes the places of a channel only when each can be posted to', () => {
	syncChannels(agent);
	scripts[0]!.emit('message', { type: 'places', places: [{ id: 'c1', name: 'General', group: 'Server' }] });
	scripts[0]!.emit('message', { type: 'places', places: [{ id: '__proto__', name: 'Bad' }] });
	scripts[0]!.emit('message', { type: 'places', places: 'c1' });
	expect(running.get('phone')!.places).toEqual([{ id: 'c1', name: 'General', group: 'Server' }]);
});

it('runs the message of a linked sender and passes nobody else on', async () => {
	syncChannels(agent);
	scripts[0]!.emit('message', { type: 'ready' });
	const write = (sender: string, id: string): boolean =>
		scripts[0]!.emit('message', { type: 'message', id, conversation: { id: 'g1', kind: 'group' }, sender: { id: sender }, text: 'hello' });
	write('2', 'm1');
	await settled();
	expect(agent.run).not.toHaveBeenCalled();
	expect(scripts[0]!.sent('typing')).toEqual([]);
	agent.run.mockRejectedValueOnce(new Error('No model is set.'));
	write('1', 'm2');
	await settled();
	expect(agent.run).toHaveBeenCalledWith(expect.any(String), 'hello', { workspace: 'default', at: expect.any(Number) });
	expect(scripts[0]!.sent('typing')).toEqual([{ type: 'typing', conversation: 'g1' }]);
	expect(scripts[0]!.sent('send')).toEqual([{ type: 'send', conversation: 'g1', text: 'Could not answer: No model is set.', reply: 'm2' }]);
});

it('starts a script that exits again, later each time, and at once again after it was connected', () => {
	syncChannels(agent);
	for (const [index, wait] of [2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000].entries()) {
		scripts[index]!.emit('exit', 1);
		expect(running.get('phone')).toMatchObject({ state: 'error', error: 'The channel stopped (code 1).' });
		jest.advanceTimersByTime(wait - 1);
		expect(fork).toHaveBeenCalledTimes(index + 1);
		jest.advanceTimersByTime(1);
		expect(fork).toHaveBeenCalledTimes(index + 2);
	}
	const last = scripts.at(-1)!;
	last.emit('message', { type: 'ready' });
	last.emit('exit', 0);
	jest.advanceTimersByTime(2000);
	expect(scripts.at(-1)).not.toBe(last);
});

it('keeps the reason the script gave when it exits', () => {
	syncChannels(agent);
	scripts[0]!.emit('message', { type: 'ready' });
	scripts[0]!.emit('message', { type: 'status', state: 'starting' });
	expect(running.get('phone')).toMatchObject({ state: 'starting', error: undefined });
	scripts[0]!.emit('message', { type: 'status', state: 'error', error: 'The token was refused.' });
	expect(running.get('phone')!.state).toBe('error');
	scripts[0]!.emit('exit', 1);
	expect(running.get('phone')!.error).toBe('The token was refused.');
});

it('hears nothing more from a channel that was switched off and does not start it again', async () => {
	syncChannels(agent);
	const [script] = scripts;
	script!.emit('exit', 1);
	channelRecord('phone', (record) => {
		record.enabled = false;
	});
	syncChannels(agent);
	jest.advanceTimersByTime(120_000);
	expect(fork).toHaveBeenCalledTimes(1);
	expect(running.has('phone')).toBe(false);

	channelRecord('phone', (record) => {
		record.enabled = true;
	});
	syncChannels(agent);
	const second = scripts[1]!;
	stopChannel('phone');
	expect(second.sent('stop')).toHaveLength(1);
	expect(second.kill).toHaveBeenCalledTimes(1);
	second.emit('message', { type: 'message', id: 'm9', conversation: { id: '1', kind: 'direct' }, sender: { id: '1' }, text: 'hello' });
	second.emit('message', { type: 'ready' });
	second.emit('exit', 0);
	await settled();
	jest.advanceTimersByTime(120_000);
	expect(agent.run).not.toHaveBeenCalled();
	expect(running.has('phone')).toBe(false);
	expect(fork).toHaveBeenCalledTimes(2);
});

it('counts as running in the folder of its plugin until its script has ended', () => {
	pluginWorkers.clear();
	syncChannels(agent);
	stopChannel('phone');
	const [worker, ...others] = pluginWorkers;
	expect(others).toEqual([]);
	expect(worker!.folder).toBe(path.join(data, 'plugins', 'phone', 'channels'));
	worker!.stop();
	expect(scripts[0]!.kill).toHaveBeenCalledTimes(2);

	scripts[0]!.emit('exit', 0);

	expect(pluginWorkers.size).toBe(0);
});

it('starts a channel again when its plugin was updated and stops it when the plugin is gone', () => {
	syncChannels(agent);
	installChannel(data, 'phone', channelManifest, '1.1.0');
	refreshPlugins();
	syncChannels(agent);
	expect(scripts[0]!.kill).toHaveBeenCalledTimes(1);
	expect(fork).toHaveBeenCalledTimes(2);
	pluginsStore.set('enabled', []);
	syncChannels(agent);
	expect(scripts[1]!.kill).toHaveBeenCalledTimes(1);
	expect(running.size).toBe(0);
});
