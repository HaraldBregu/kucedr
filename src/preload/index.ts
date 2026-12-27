import { memory } from './memory';
import { bots } from './bots';
export { memory } from './memory';
import { contextBridge } from 'electron';
import { AppChannels } from '../shared/ipc_channels_definitions';
import { typedSend } from '../shared/ipc_types';
import { agent } from './agent';
import { coding } from './coding';
import { app } from './app';
import { recorder } from './recorder';
import { tasks } from './tasks';
import { mcp } from './mcp';
import { drive } from './drive';
import { models } from './models';
import { provider } from './provider';
import { search } from './search';
import { skills } from './skills';
import { plugins } from './plugins';
import { scripts } from './scripts';
import { events } from './events';
import { services } from './services';
import { library } from './library';
import { storage } from './storage';
import { database } from './database';
import { apps } from './apps';
import { win } from './win';
import { data } from './data';
import { terminalAPI } from './terminal';
import { browserPane } from './browser';
import { auth } from './auth';
import { cloud } from './cloud';
import { workspaces } from './workspaces';

window.addEventListener('DOMContentLoaded', () => {
	const refresh = (): void => typedSend(AppChannels.refreshMicrophones);
	navigator.mediaDevices?.addEventListener('devicechange', refresh);
	refresh();
});

export { agent } from './agent';
export { coding, coder } from './coding';
export { app } from './app';
export { recorder } from './recorder';
export { tasks } from './tasks';
export { mcp } from './mcp';
export { drive } from './drive';
export { models } from './models';
export { provider } from './provider';
export { search } from './search';
export { skills } from './skills';
export { plugins } from './plugins';
export { scripts } from './scripts';
export { events } from './events';
export { services } from './services';
export { library } from './library';
export { storage } from './storage';
export { database } from './database';
export { apps } from './apps';
export { data } from './data';
export { terminalAPI } from './terminal';
export { browserPane } from './browser';
export { auth } from './auth';
export { cloud } from './cloud';
export { workspaces } from './workspaces';

if (process.contextIsolated) {
	try {
		contextBridge.exposeInMainWorld('memory', memory);
		contextBridge.exposeInMainWorld('bots', bots);
		contextBridge.exposeInMainWorld('app', app);
		contextBridge.exposeInMainWorld('win', win);
		contextBridge.exposeInMainWorld('agent', agent);
		contextBridge.exposeInMainWorld('coding', coding);
		contextBridge.exposeInMainWorld('coder', coding);
		contextBridge.exposeInMainWorld('recorder', recorder);
		contextBridge.exposeInMainWorld('tasks', tasks);
		contextBridge.exposeInMainWorld('skills', skills);
		contextBridge.exposeInMainWorld('plugins', plugins);
		contextBridge.exposeInMainWorld('scripts', scripts);
		contextBridge.exposeInMainWorld('events', events);
		contextBridge.exposeInMainWorld('services', services);
		contextBridge.exposeInMainWorld('library', library);
		contextBridge.exposeInMainWorld('mcp', mcp);
		contextBridge.exposeInMainWorld('drive', drive);
		contextBridge.exposeInMainWorld('models', models);
		contextBridge.exposeInMainWorld('storage', storage);
		contextBridge.exposeInMainWorld('database', database);
		contextBridge.exposeInMainWorld('provider', provider);
		contextBridge.exposeInMainWorld('search', search);
		contextBridge.exposeInMainWorld('apps', apps);
		contextBridge.exposeInMainWorld('dataControls', data);
		contextBridge.exposeInMainWorld('terminalAPI', terminalAPI);
		contextBridge.exposeInMainWorld('browserPane', browserPane);
		contextBridge.exposeInMainWorld('auth', auth);
		contextBridge.exposeInMainWorld('cloud', cloud);
		contextBridge.exposeInMainWorld('workspaces', workspaces);
	} catch (error) {
		console.error('[preload] Failed to expose IPC APIs:', error);
	}
} else {
	// @ts-ignore (define in dts)
	globalThis.app = app;
	Object.assign(globalThis, { memory, bots });
	// @ts-ignore (define in dts)
	globalThis.win = win;
	// @ts-ignore (define in dts)
	globalThis.agent = agent;
	// @ts-ignore (define in dts)
	globalThis.coding = coding;
	globalThis.coder = coding;
	// @ts-ignore (define in dts)
	globalThis.recorder = recorder;
	// @ts-ignore (define in dts)
	globalThis.tasks = tasks;
	// @ts-ignore (define in dts)
	globalThis.skills = skills;
	// @ts-ignore (define in dts)
	globalThis.plugins = plugins;
	Object.assign(globalThis, { scripts, services, events });
	// @ts-ignore (define in dts)
	globalThis.library = library;
	// @ts-ignore (define in dts)
	globalThis.mcp = mcp;
	Object.assign(globalThis, { drive });
	// @ts-ignore (define in dts)
	globalThis.models = models;
	// @ts-ignore (define in dts)
	globalThis.storage = storage;
	// @ts-ignore (define in dts)
	globalThis.database = database;
	// @ts-ignore (define in dts)
	globalThis.provider = provider;
	// @ts-ignore (define in dts)
	globalThis.search = search;
	// @ts-ignore (define in dts)
	globalThis.apps = apps;
	// @ts-ignore (define in dts)
	globalThis.dataControls = data;
	// @ts-ignore (define in dts)
	globalThis.terminalAPI = terminalAPI;
	// @ts-ignore (define in dts)
	globalThis.browserPane = browserPane;
	// @ts-ignore (define in dts)
	globalThis.auth = auth;
	// @ts-ignore (define in dts)
	globalThis.cloud = cloud;
	// @ts-ignore (define in dts)
	globalThis.workspaces = workspaces;
}
