const mem = {
	active: [] as { id: string; changes: { id: string; from: boolean; to: boolean }[] }[],
	custom: [] as { id: string; name: string; switches: Record<string, boolean> }[],
	servers: [] as Record<string, unknown>[],
	keep: false,
	tabs: true,
};

jest.mock('../../../../src/main/presets/state', () => ({
	getActivePresets: () => mem.active,
	setActivePresets: (next: typeof mem.active) => (mem.active = [...next]),
	getCustomPresets: () => mem.custom,
	setCustomPresets: (next: typeof mem.custom) => (mem.custom = [...next]),
}));
jest.mock('../../../../src/main/plugins/plugins_scan', () => ({ scanPlugins: () => [] }));
jest.mock('../../../../src/main/plugins/plugins_disabled', () => ({ disabledPlugins: () => new Set() }));
jest.mock('../../../../src/main/mcp/mcp_store_state', () => ({
	getMcpServersState: () => mem.servers,
	setMcpServersState: (next: Record<string, unknown>[]) => (mem.servers = next),
}));
jest.mock('../../../../src/main/settings_store', () => ({
	getKeepLess: () => mem.keep,
	setKeepLess: (value: boolean) => (mem.keep = value),
	getReopenTabs: () => mem.tabs,
	setReopenTabs: (value: boolean) => (mem.tabs = value),
}));
jest.mock('../../../../src/main/mask/settings', () => ({
	getMask: () => ({ personal: false }),
	setMask: jest.fn(),
}));
jest.mock('../../../../src/main/agent/sandbox/sites', () => ({
	getSites: () => ({ strict: false }),
	setSites: jest.fn(),
}));

import { savePreset } from '../../../../src/main/presets/save';
import { setPreset } from '../../../../src/main/presets/set';

beforeEach(() => {
	mem.active = [];
	mem.custom = [];
	mem.keep = false;
	mem.tabs = true;
	mem.servers = [
		{ id: 'docs', type: 'http', url: 'https://x.test', enabled: false },
		{ id: 'bare', type: 'stdio', command: 'run', env: { KEY: '' }, enabled: false },
	];
});

describe('custom presets', () => {
	it('rejects unknown switches, bad names and empty selections', () => {
		expect(() => savePreset('a', { nope: true })).toThrow('Unknown setting');
		expect(() => savePreset('a', { 'mcp:ghost': true })).toThrow('Unknown setting');
		expect(() => savePreset(' ', { keep: true })).toThrow('Invalid preset name');
		expect(() => savePreset('x'.repeat(61), { keep: true })).toThrow('Invalid preset name');
		expect(() => savePreset('a', {})).toThrow('at least one');
	});

	it('turns an installed MCP server on and restores it', () => {
		const [info] = savePreset('Docs', { 'mcp:docs': true }).filter((p) => p.custom);
		setPreset(info.id, true);
		expect(mem.servers[0].enabled).toBe(true);
		setPreset(info.id, false);
		expect(mem.servers[0].enabled).toBe(false);
	});

	it('refuses a server that is not configured, naming it', () => {
		const [info] = savePreset('Bare', { 'mcp:bare': true }).filter((p) => p.custom);
		expect(() => setPreset(info.id, true)).toThrow('mcp:bare');
		expect(mem.servers[1].enabled).toBe(false);
	});

	it('refuses a server that was removed, naming it', () => {
		const [info] = savePreset('Docs', { 'mcp:docs': true }).filter((p) => p.custom);
		mem.servers = [];
		expect(() => setPreset(info.id, true)).toThrow('mcp:docs');
	});
});

describe('overlap', () => {
	it('refuses a second preset sharing a switch and allows disjoint ones', () => {
		savePreset('One', { keep: true });
		savePreset('Two', { keep: true, tabs: false });
		savePreset('Three', { 'mcp:docs': true });
		const [one, two, three] = mem.custom;
		setPreset(one.id, true);
		expect(() => setPreset(two.id, true)).toThrow('keep');
		setPreset(three.id, true);
		expect(mem.active).toHaveLength(2);
		setPreset(one.id, false);
		setPreset(two.id, true);
		expect(mem.tabs).toBe(false);
	});
});
