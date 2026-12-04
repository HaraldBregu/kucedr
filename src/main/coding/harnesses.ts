import type { CodingHarnessInfo } from '../../shared/coding_types';
import type { ModelHarness } from '../../shared/model_types';
import type { AuthenticationType } from '../../shared/provider_types';
import { modelsFor } from '../models';
import { ACP_AGENTS } from './acp_agents';
import { SDK_AGENTS } from './sdk_agents';
import type { AcpLaunch } from './harness/types';

export interface CodingHarnessEntry {
	readonly info: CodingHarnessInfo;
	readonly protocol?: string;
	readonly harness?: ModelHarness;
	readonly launch?: AcpLaunch;
	readonly sdk?: (typeof SDK_AGENTS)[number];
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
		...SDK_AGENTS.map((sdk) => ({
			info: { id: sdk.id, name: sdk.name, provider: { id: sdk.id, name: sdk.name }, setup: sdk.setup },
			protocol: 'sdk',
			sdk,
			credentialKey: `${sdk.id}:sdk`,
		})),
		...ACP_AGENTS.map(({ id, name, ...launch }) => ({
			info: { id, name, provider: { id, name } },
			protocol: 'acp',
			launch,
			credentialKey: `${id}:acp`,
		})),
	];
}
