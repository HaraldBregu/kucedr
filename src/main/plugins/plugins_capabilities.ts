import { pluginCapabilitySchema } from '../../shared/plugin_manifest';
import type { AgentToolScope } from '../../shared/agent_tools';
import { pluginsStore } from './plugins_store';
import { scanPlugins } from './plugins_scan';

const sorted = (scopes: readonly AgentToolScope[] | undefined): AgentToolScope[] =>
	[...new Set(scopes)].sort();

export function declaredCapabilities(pluginId: string): AgentToolScope[] {
	return sorted(scanPlugins().find(({ id }) => id === pluginId)?.manifest?.capabilities);
}

export function approvedCapabilities(pluginId: string): AgentToolScope[] {
	const stored = pluginsStore.get('capabilities')[pluginId];
	if (stored === undefined) {
		const declared = declaredCapabilities(pluginId);
		approveCapabilities(pluginId, declared);
		return declared;
	}
	return sorted(stored.filter((scope): scope is AgentToolScope => pluginCapabilitySchema.safeParse(scope).success));
}

export function approveCapabilities(pluginId: string, scopes: readonly AgentToolScope[]): void {
	pluginsStore.set('capabilities', { ...pluginsStore.get('capabilities'), [pluginId]: sorted(scopes) });
}
