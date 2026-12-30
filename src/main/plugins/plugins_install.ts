import { existsSync } from 'node:fs';
import { cp, mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { PluginInfo } from '../../shared/plugin_types';
import { mcpPool } from '../agent/tools/mcp/pool';
import { isAppId } from '../apps/app_id';
import { pluginApps } from '../apps/app_plugins';
import { listLocalMcpServers } from '../mcp/mcp_local_list';
import { pluginMcpAddresses } from '../mcp/mcp_plugin_addresses';
import { dropPluginMcpServers } from '../mcp/mcp_plugin_drop';
import { enablePluginMcpServers } from '../mcp/mcp_plugin_enable';
import { movePluginMcpServers } from '../mcp/mcp_plugin_move';
import { refreshPluginMcpServers } from '../mcp/mcp_plugin_refresh';
import { approvedCapabilities, approveCapabilities } from './plugins_capabilities';
import { listPlugins } from './plugins_list';
import { readPlugin } from './plugins_read';
import { pluginsRoot } from './plugins_root';
import { refreshPlugins } from './plugins_scan';
import { stopPlugin } from './plugins_stop';
import { pluginsStore } from './plugins_store';
import { validatePluginContents } from './plugins_validate_contents';
import { reloadPlugins } from './plugins_watch';
import { phrase } from '../phrase';

/** What a catalogue entry says the archive holds. */
export interface ExpectedPlugin {
	readonly id: string;
	readonly version: string;
}

/**
 * Copies a plugin folder into the plugins root; an existing install with the same id is replaced.
 * A new install starts enabled; an update keeps its on or off state.
 */
export async function installPlugin(
	source: string,
	expected?: ExpectedPlugin,
	signal?: AbortSignal
): Promise<PluginInfo> {
	const root = pluginsRoot();
	await mkdir(root, { recursive: true });
	const staging = path.join(root, `.install-${randomUUID()}`);
	let backup: string | undefined;
	try {
		await cp(source, staging, { recursive: true, errorOnExist: true, verbatimSymlinks: true });
		const manifest = readPlugin(staging, expected?.id ?? null);
		if (expected && manifest.version !== expected.version)
			throw new Error(phrase('pluginVersion', { version: manifest.version, version2: expected.version }));
		validatePluginContents(staging, manifest);
		const apps = pluginApps();
		for (const id of manifest.contributes.apps) {
			if (!isAppId(id))
				throw new Error(`apps/${id}: app ids must use lowercase letters, digits, - and _.`);
			const other = apps.find((app) => app.id === id && app.plugin.id !== manifest.id);
			if (other) throw new Error(phrase('pluginAppTaken', { id, name: other.plugin.name }));
		}
		const destination = path.join(root, manifest.id);
		signal?.throwIfAborted();
		const addresses = pluginMcpAddresses(destination);
		if (existsSync(destination)) {
			approvedCapabilities(manifest.id);
			await stopPlugin(manifest.id, destination);
			backup = path.join(root, `.backup-${manifest.id}.${randomUUID()}`);
			await rename(destination, backup);
		} else {
			approveCapabilities(manifest.id, manifest.capabilities ?? []);
			pluginsStore.set('enabled', [...new Set([...pluginsStore.get('enabled'), manifest.id])]);
		}
		try {
			await rename(staging, destination);
		} catch (error) {
			// Forgotten first: if the old version cannot be put back either, it stays for the next start to put back.
			const old = backup;
			backup = undefined;
			if (old) await rename(old, destination);
			throw error;
		}
		refreshPlugins();
		movePluginMcpServers(addresses, destination);
		const off = dropPluginMcpServers(addresses, destination);
		enablePluginMcpServers(destination, off);
		refreshPluginMcpServers(destination);
		for (const { id } of listLocalMcpServers(path.join(destination, 'mcp')).servers) mcpPool.forget(id);
		const installed = listPlugins().find((plugin) => plugin.id === manifest.id);
		if (!installed) throw new Error(phrase('pluginUnreadable'));
		return installed;
	} finally {
		// Starts the channels again that were stopped for it, also where the plugins folder cannot be watched.
		reloadPlugins();
		await rm(staging, { recursive: true, force: true });
		if (backup) await rm(backup, { recursive: true, force: true });
	}
}
