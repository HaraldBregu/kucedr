import type { CodingHarnessInfo } from '../../shared/coding_types';
import type { AuthenticationType } from '../../shared/provider_types';
import { pluginAgents, type PluginAgent } from '../plugins/agents/plugin_agent_list';

export interface CodingHarnessEntry {
	readonly info: CodingHarnessInfo;
	readonly protocol?: string;
	readonly agent?: PluginAgent;
	readonly authentication?: AuthenticationType;
	readonly default?: boolean;
	readonly credentialKey: string;
}

export function codingHarnesses(): CodingHarnessEntry[] {
	return pluginAgents().map((agent) => ({
		info: {
			id: agent.plugin.id,
			name: agent.title,
			type: agent.name,
			description: agent.description,
			provider: { id: agent.plugin.id, name: agent.title },
			...(agent.setup ? { setup: agent.setup } : {}),
			...(agent.apiKeyUrl ? { apiKeyUrl: agent.apiKeyUrl } : {}),
		},
		protocol: 'sdk',
		agent,
		...(agent.authentication ? { authentication: agent.authentication } : {}),
		...(agent.default ? { default: agent.default } : {}),
		credentialKey: `${agent.plugin.id}:agent`,
	}));
}
