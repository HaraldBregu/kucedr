import { installCatalogPlugin, removePlugin } from '../../../plugins';
import { installed } from './installed';

export async function change(
	action: 'install' | 'update' | 'uninstall',
	id: string,
	registry: Array<Record<string, unknown>>,
	signal?: AbortSignal
): Promise<Record<string, unknown>> {
	if (action === 'uninstall') {
		await removePlugin(id);
		return { uninstalled: true };
	}
	if (action === 'update') {
		const remote = registry.find((plugin) => plugin.id === id);
		if (!remote?.installed) throw new Error(`Plugin "${id}" is not installed from the registry.`);
		if (!remote.update) throw new Error(`Plugin "${id}" is already at the registry version ${String(remote.version)}.`);
	}
	return { installed: installed(await installCatalogPlugin(id, { signal })) };
}
