import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-catalog-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import { app } from 'electron';
import { availablePlugins } from '../../../../src/main/plugins/plugins_available';
import { approvedCapabilities, approveCapabilities } from '../../../../src/main/plugins/plugins_capabilities';
import { listCatalog, PLUGINS_CATALOG_URL } from '../../../../src/main/plugins/plugins_catalog';
import { downloadPlugin } from '../../../../src/main/plugins/plugins_download';
import { installCatalogPlugin } from '../../../../src/main/plugins/plugins_install_catalog';
import { recoverPluginInstalls } from '../../../../src/main/plugins/plugins_recover';
import { pluginsRoot } from '../../../../src/main/plugins/plugins_root';
import { refreshPlugins } from '../../../../src/main/plugins/plugins_scan';
import { compareVersions } from '../../../../src/main/plugins/plugins_version_compare';

const integrity = `sha512-${'A'.repeat(86)}==`;
const entry = (id: string, more = {}) => ({ id, description: `About ${id}`, repository: `https://github.com/Kucedr/${id}`, ref: 'v1', integrity, ...more });
const manifest = (id: string, version = '1.0.0', more = {}) => ({ schemaVersion: 5, id, title: id, version, description: 'A plugin.', author: 'Someone', ...more });
let answers: Record<string, unknown>;
const asked = (): string[] => jest.mocked(globalThis.fetch).mock.calls.map(([url]) => String(url));
const installed = (id: string, version: string, folder = id): void => {
	mkdirSync(path.join(pluginsRoot(), folder, 'skills', 'help'), { recursive: true });
	writeFileSync(path.join(pluginsRoot(), folder, 'skills', 'help', 'SKILL.md'), '---\nname: help\ndescription: Helps.\n---\nHelp.');
	writeFileSync(path.join(pluginsRoot(), folder, 'manifest.json'), JSON.stringify(manifest(id, version)));
	refreshPlugins();
};
const lists = (plugins: unknown[], manifests: Record<string, unknown>): void => {
	answers = { [PLUGINS_CATALOG_URL]: { version: 1, plugins } };
	for (const [id, value] of Object.entries(manifests)) answers[`https://raw.githubusercontent.com/Kucedr/${id}/v1/manifest.json`] = value;
};

beforeEach(() => {
	rmSync(pluginsRoot(), { recursive: true, force: true });
	refreshPlugins();
	jest.spyOn(app, 'getVersion').mockReturnValue('1.4.0');
	jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
		const answer = answers[String(url)];
		return answer === undefined ? new Response('', { status: 404 }) : new Response(JSON.stringify(answer));
	});
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => rmSync(root, { recursive: true, force: true }));

it.each([
	['1.10.0', '1.9.9'],
	['2.0.0', '2.0.0-beta.3'],
	['2.0.0-beta.10', '2.0.0-beta.9'],
	['2.0.0-beta', '2.0.0-alpha.9'],
	['2.0.0-beta.1', '2.0.0-beta'],
	['2.0.0-beta.a', '2.0.0-beta.1'],
	['2.0.1-0', '2.0.0+build.7'],
])('takes %s for newer than %s', (newer, older) => {
	expect(compareVersions(newer, older)).toBeGreaterThan(0);
	expect(compareVersions(older, newer)).toBeLessThan(0);
	expect(compareVersions(newer, `${newer.split('+')[0]}+other`)).toBe(0);
});

it('offers new plugins and newer versions, but none the app is too old for', async () => {
	installed('current', '2.0.0');
	installed('older', '1.9.0');
	lists(
		['current', 'older', 'fresh', 'future'].map((id) => entry(id)),
		{ current: manifest('current', '2.0.0'), older: manifest('older', '1.10.0'), fresh: manifest('fresh'), future: manifest('future', '1.0.0', { minAppVersion: '1.5.0' }) }
	);

	const offered = await availablePlugins();
	expect(offered.map(({ id, version, update }) => [id, version, update])).toEqual([['older', '1.10.0', true], ['fresh', '1.0.0', false]]);
	expect(offered[1].url).toBe('https://github.com/Kucedr/fresh/releases/download/v1/fresh-1.0.0.tgz');
});

it('leaves out an entry it cannot read and keeps the rest', async () => {
	lists(
		[entry('good', { contains: ['skills', 'viruses'] }), entry('elsewhere', { repository: 'https://evil.test/Kucedr/elsewhere' }), entry('broken'), entry('gone')],
		{ good: manifest('good'), broken: { title: 'No version' } }
	);

	const plugins = await listCatalog();
	expect(plugins.map(({ id, contains }) => [id, contains])).toEqual([['good', ['skills']]]);
	expect(asked().some((url) => url.includes('evil.test'))).toBe(false);
});

it.each([[{ id: '../escape' }], [{ path: '../other' }], [{ path: 'a/../../b' }], [{ integrity: 'sha1-abc' }]])('refuses a list with an entry like %j', async (change) => {
	lists([entry('good'), entry('bad', change)], { good: manifest('good') });
	await expect(listCatalog()).rejects.toThrow();
});

it('installs only what is listed with a checksum', async () => {
	lists([entry('open', { integrity: undefined })], { open: manifest('open') });

	await expect(installCatalogPlugin('open')).rejects.toThrow('checksum');
	await expect(installCatalogPlugin('unknown')).rejects.toThrow('unknown');
	expect(asked().some((url) => url.endsWith('.tgz'))).toBe(false);
});

it('downloads only over https, also after a redirect, and only up to the limit', async () => {
	answers = {};
	await expect(downloadPlugin('http://plugins.test/a.tgz')).rejects.toThrow('over https');
	await expect(downloadPlugin('a.tgz')).rejects.toThrow();
	expect(globalThis.fetch).not.toHaveBeenCalled();

	const answer = (url: string, init: ResponseInit = {}) =>
		jest.mocked(globalThis.fetch).mockImplementationOnce(async () => Object.defineProperty(new Response('data', init), 'url', { value: url }));
	answer('http://mirror.test/a.tgz');
	await expect(downloadPlugin('https://plugins.test/a.tgz')).rejects.toThrow('over https');
	answer('https://plugins.test/a.tgz', { headers: { 'content-length': String(201 * 1024 * 1024) } });
	await expect(downloadPlugin('https://plugins.test/a.tgz')).rejects.toThrow(/large|MB/);
	answer('https://plugins.test/a.tgz', { status: 503 });
	await expect(downloadPlugin('https://plugins.test/a.tgz')).rejects.toThrow('503');
});

it('puts a plugin back that an update cut short left aside, and clears the rest', () => {
	installed('kept', '2.0.0');
	installed('kept', '1.0.0', '.backup-kept.1111');
	installed('lost', '1.0.0', '.backup-lost.2222');
	installed('half', '1.0.0', '.install-3333');

	recoverPluginInstalls();

	expect(readdirSync(pluginsRoot()).sort()).toEqual(['kept', 'lost']);
	expect(JSON.parse(readFileSync(path.join(pluginsRoot(), 'kept', 'manifest.json'), 'utf8')).version).toBe('2.0.0');
});

it('gives a plugin that asks for more after an update no more than the user agreed to', () => {
	installed('mail', '1.0.0');
	approveCapabilities('mail', ['read'] as never);
	writeFileSync(path.join(pluginsRoot(), 'mail', 'manifest.json'), JSON.stringify(manifest('mail', '2.0.0', { capabilities: ['read', 'write'] })));
	refreshPlugins();

	expect(approvedCapabilities('mail')).toEqual(['read']);
});
