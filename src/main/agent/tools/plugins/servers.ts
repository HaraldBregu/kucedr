import type { PluginInfo } from '../../../../shared/plugin_types';
import { mcpServerState } from '../../../mcp';
import { untrustedError } from '../../runner/untrusted_error';

/** What became of a plugin's MCP servers: on with their tools, on without any and why, or off. */
export function servers(plugin: PluginInfo): Record<string, unknown> {
	const { mcp } = plugin.contributes;
	if (!plugin.enabled || mcp.length === 0) return {};
	return {
		mcpServers: mcp.map((id) => {
			const state = mcpServerState(id);
			return {
				id,
				...state,
				...(state.error ? { error: untrustedError(state.error) } : {}),
				...(state.enabled ? {} : { next: 'The user turns it on in Settings › MCP servers.' }),
			};
		}),
	};
}
