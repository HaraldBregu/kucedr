import type { AgentToolScope } from '../../../shared/agent_tools';
import { findMcpService } from '../../mcp/manifest';
import { getMcpServers } from '../../mcp';
import { approvedCapabilities, declaredCapabilities } from '../../plugins/plugins_capabilities';

const EFFECTS = { read: 'read', write: 'write', external: 'external', spend: 'paid' } as const;

export interface PluginTool {
	readonly pluginId: string;
	readonly declared: AgentToolScope[];
	readonly effects: (typeof EFFECTS)[AgentToolScope][];
	readonly changed?: string;
}

export function pluginTool(serverId: string): PluginTool | undefined {
	const server = getMcpServers()[serverId];
	const pluginId =
		server?.type === 'http' ? findMcpService(server.url)?.provider.plugin?.id : undefined;
	if (!pluginId) return undefined;
	const declared = declaredCapabilities(pluginId);
	const approved = approvedCapabilities(pluginId);
	const text = (scopes: readonly string[]): string => scopes.join(', ') || 'none';
	return {
		pluginId,
		declared,
		effects: declared.map((scope) => EFFECTS[scope]),
		...(declared.join() === approved.join()
			? {}
			: { changed: `${text(approved)} → ${text(declared)}` }),
	};
}
