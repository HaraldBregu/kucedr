import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { refreshPlugins } from '../../../../src/main/plugins/plugins_scan';
import { pluginTraffic } from '../../../../src/main/plugins/plugins_traffic';

let mockBundledRoot: string;
let thePluginRoot: string;
let root: string;

jest.mock('../../../../src/main/plugins/plugins_bundled_root', () => ({
	bundledPluginsRoot: () => mockBundledRoot,
}));
jest.mock('../../../../src/main/plugins/plugins_root', () => ({
	pluginsRoot: () => thePluginRoot,
}));
jest.mock('../../../../src/main/plugins/plugins_store', () => ({
	pluginsStore: { get: (key: string) => (key === 'enabled' ? ['search', 'provider', 'cloudapp', 'quiet'] : []) },
}));

function manifest(id: string, title: string): string {
	return JSON.stringify({
		schemaVersion: 5,
		id,
		title,
		version: '1.0.0',
		description: `${title} capabilities`,
		author: 'Kucedr',
	});
}

function write(directory: string, rel: string, contents: string): void {
	const file = path.join(directory, rel);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, contents);
}

beforeEach(() => {
	root = mkdtempSync(path.join(os.tmpdir(), 'kucedr-plugin-traffic-'));
	thePluginRoot = path.join(root, 'installed');
	mockBundledRoot = path.join(root, 'bundled');
	mkdirSync(mockBundledRoot);
	mkdirSync(thePluginRoot);

	// A provider plugin: model url, web search service, and a separate model-only host.
	const search = path.join(thePluginRoot, 'search');
	write(search, 'manifest.json', manifest('search', 'Search'));
	write(
		search,
		'models/pro/manifest.json',
		JSON.stringify({ id: 'pro', name: 'Pro', type: 'large-language-model', location: 'remote', authentication: 'api-key', url: 'https://api.search.example/v1', metadata: { promptAttachments: [] } })
	);
	write(
		search,
		'services/web-search/manifest.json',
		JSON.stringify({
			id: 'web-search',
			name: 'Web Search',
			type: 'SEARCH_ENGINE',
			url: 'https://api.search.example/search',
			authentication: 'api-key',
		})
	);

	// A provider plugin whose models each carry a shared host (already merged into provider).
	const provider = path.join(thePluginRoot, 'provider');
	write(provider, 'manifest.json', manifest('provider', 'Provider'));
	write(
		provider,
		'models/base/manifest.json',
		JSON.stringify({ id: 'base', name: 'Base', type: 'large-language-model', location: 'remote', authentication: 'api-key', url: 'https://api.provider.example/v1', metadata: { promptAttachments: [] } })
	);

	// A plugin with a remote app entry and a local (non-network) app entry.
	const apps = path.join(thePluginRoot, 'cloudapp');
	write(apps, 'manifest.json', manifest('cloudapp', 'Cloud App'));
	write(
		apps,
		'apps/remote/manifest.json',
		JSON.stringify({ title: 'Remote', description: 'Remote app', metadata: { version: '1.0.0', category: 'web', entry: 'https://app.cloudapp.example/start' } })
	);
	write(
		apps,
		'apps/local/manifest.json',
		JSON.stringify({ title: 'Local', description: 'Local app', metadata: { version: '1.0.0', category: 'web', entry: 'index.html' } })
	);

	// A plugin declaring no network hosts must be left out.
	write(path.join(thePluginRoot, 'quiet'), 'manifest.json', manifest('quiet', 'Quiet'));

	refreshPlugins();
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
	refreshPlugins();
});

test('lists the distinct hosts each installed plugin declares', () => {
	const traffic = pluginTraffic();
	const expected = [
		{ pluginId: 'cloudapp', pluginName: 'Cloud App', hosts: ['app.cloudapp.example'] },
		{ pluginId: 'provider', pluginName: 'Provider', hosts: ['api.provider.example'] },
		{ pluginId: 'search', pluginName: 'Search', hosts: ['api.search.example'] },
	];
	expect(traffic).toEqual(expected);
});

test('deduplicates a host declared several times by one plugin', () => {
	const hosts = pluginTraffic().find((entry) => entry.pluginId === 'search')?.hosts;
	expect(hosts).toEqual(['api.search.example']);
});