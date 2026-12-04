import type { CodingHarnessInfo } from '../../shared/coding_types';
import type { ModelHarness } from '../../shared/model_types';
import type { AuthenticationType } from '../../shared/provider_types';
import { modelsFor } from '../models';
import { pluginAgents, type PluginAgent } from '../plugins/agents/plugin_agent_list';

export interface CodingHarnessEntry {
	readonly info: CodingHarnessInfo;
	readonly protocol?: string;
	readonly harness?: ModelHarness;
	readonly agent?: PluginAgent;
	readonly authentication?: AuthenticationType;
	readonly default?: boolean;
	readonly credentialKey: string;
}

export function codingHarnesses(): CodingHarnessEntry[] {
	return [
		...modelsFor('coding-agent').map((model) => ({
			info: {
				id: model.id,
				name: model.name,
				provider: {
					id: `${model.provider.id}-${model.id}`,
					name: `${model.provider.name} ${model.name}`,
				},
			},
			protocol: model.metadata?.protocol,
			harness: model.metadata?.harness,
			authentication: model.authentication,
			default: model.default,
			credentialKey: `${model.id}:${model.provider.id}`,
		})),
		...pluginAgents().map((agent) => ({
			info: {
				id: agent.name,
				name: agent.title,
				provider: { id: agent.name, name: agent.title },
				...(agent.setup ? { setup: agent.setup } : {}),
			},
			protocol: 'sdk',
			agent,
			credentialKey: `${agent.name}:sdk`,
		})),
	];
}
