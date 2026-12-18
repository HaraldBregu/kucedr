import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { PluginTraffic } from '../../shared/plugin_types';
import { disabledPlugins } from './plugins_disabled';
import { scanPlugins } from './plugins_scan';
import { readChannel } from '../channels/read';

/** The host of an absolute http(s) address, or null when the value is not one. */
function hostOf(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	try {
		const url = new URL(value);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		return url.host;
	} catch {
		return null;
	}
}

/** Collects an entry's declared network hosts from the fields the app already validates. */
function hostsOf(value: unknown, fields: readonly string[]): string[] {
	const hosts: string[] = [];
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return hosts;
	const entry = value as Record<string, unknown>;
	for (const field of fields) {
		const host = hostOf(entry[field]);
		if (host) hosts.push(host);
	}
	return hosts;
}

/** Reads `apps/<id>/manifest.json` and keeps the absolute-URL entries. */
function appHosts(directory: string): string[] {
	const appsDirectory = path.join(directory, 'apps');
	const hosts: string[] = [];
	if (!existsSync(appsDirectory)) return hosts;
	for (const entry of readdirSync(appsDirectory, { withFileTypes: true })) {
		if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
		try {
			const manifest: unknown = JSON.parse(
				readFileSync(path.join(appsDirectory, entry.name, 'manifest.json'), 'utf8')
			);
			const metadata = (manifest as Record<string, unknown> | null)?.metadata as
				| Record<string, unknown>
				| undefined;
			const host = hostOf(metadata?.entry);
			if (host) hosts.push(host);
		} catch {
			// A broken app manifest already marks the plugin as erred elsewhere; skip the entry here.
		}
	}
	return hosts;
}

/** The network hosts each installed plugin declares in its manifests; used by the Privacy centre. */
export function pluginTraffic(): PluginTraffic[] {
	const disabled = disabledPlugins();
	return scanPlugins()
		.filter(({ id, error, manifest }) => !disabled.has(id) && !error && manifest)
		.map(({ id, directory, manifest }) => {
			const hosts = new Set<string>();
			if (manifest?.provider) {
				const provider = manifest.provider;
				for (const host of hostsOf(provider, ['baseUrl', 'modelsUrl'])) hosts.add(host);
				for (const model of provider.models ?? []) {
					for (const host of hostsOf(model, ['url'])) hosts.add(host);
				}
				for (const server of provider.mcp_servers ?? []) {
					for (const host of hostsOf(server, ['url'])) hosts.add(host);
				}
				for (const database of provider.vector_databases ?? []) {
					for (const host of hostsOf(database, ['url'])) hosts.add(host);
				}
				for (const webSearch of provider.web_search ?? []) {
					for (const host of hostsOf(webSearch, ['url'])) hosts.add(host);
				}
				for (const host of hostsOf(provider.storage?.metadata, ['endpointTemplate'])) hosts.add(host);
			}
			for (const host of appHosts(directory)) hosts.add(host);
			if (manifest?.contributes.channels.length)
				try {
					for (const host of readChannel(path.join(directory, 'channels')).hosts) hosts.add(host);
				} catch {
					// A channel manifest that cannot be read starts no channel, so it contacts nothing.
				}
			return { pluginId: id, pluginName: manifest?.title ?? id, hosts: [...hosts].sort() };
		})
		.filter(({ hosts }) => hosts.length > 0);
}