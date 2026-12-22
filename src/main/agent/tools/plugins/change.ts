import { installCatalogPlugin } from '../../../plugins';
import { uninstallPlugin } from '../../../plugins/uninstall';
import { mcpServerState, startMcpCatalogBackfill, testMcpServer } from '../../../mcp';
import { installed } from './installed';
import { servers } from './servers';

export async function change(
	action: 'install' | 'update' | 'uninstall',
	id: string,
	registry: Array<Record<string, unknown>>,
	signal?: AbortSignal
): Promise<Record<string, unknown>> {
	if (action === 'uninstall') {
		await uninstallPlugin(id);
		return { uninstalled: true };
	}
	if (action === 'update') {
		const remote = registry.find((plugin) => plugin.id === id);
		if (!remote?.installed) throw new Error(`Plugin "${id}" is not installed from the registry.`);
		if (!remote.update) throw new Error(`Plugin "${id}" is already at the registry version ${String(remote.version)}.`);
	}
	const plugin = await installCatalogPlugin(id, { signal });
	// An update can add tools to a server whose command stays the same.
	if (action === 'update')
		await Promise.all(
			plugin.contributes.mcp.filter((server) => mcpServerState(server).enabled).map((server) => testMcpServer(server))
		);
	await startMcpCatalogBackfill();
	return { installed: installed(plugin), ...servers(plugin) };
}
