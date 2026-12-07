import type { CodingHarnessInfo } from '../../shared/coding_types';
import type { AuthenticationType } from '../../shared/provider_types';

export interface CodingAgent {
	readonly id: string;
	readonly title: string;
	readonly description: string;
	/** The adapter the coder worker loads, by id. */
	readonly entry: string;
	readonly authentication?: AuthenticationType;
	readonly setup?: 'model' | 'key';
	readonly providers?: readonly string[];
	readonly apiKeyUrl?: string;
	readonly default?: boolean;
	readonly instructionFiles?: readonly string[];
}

export interface CodingHarnessEntry {
	readonly info: CodingHarnessInfo;
	readonly protocol?: string;
	readonly agent?: CodingAgent;
	readonly authentication?: AuthenticationType;
	readonly default?: boolean;
	readonly credentialKey: string;
}

const AGENTS: readonly CodingAgent[] = [
	{
		id: 'cline',
		title: 'Cline',
		description:
			'Cline coding agent, run through its SDK. Sign in with a Cline account, a ChatGPT subscription or Oracle Code Assist in Settings > Coding.',
		entry: 'cline',
		authentication: 'oauth2',
	},
	{
		id: 'pi',
		title: 'Pi',
		description:
			'Pi coding agent, run through its SDK. Sign in with a subscription account or a provider API key in Settings > Coding.',
		entry: 'pi',
		authentication: 'oauth2',
	},
	{
		id: 'hermes',
		title: 'Hermes',
		description:
			'Hermes Agent by Nous Research, run over ACP. Install it and set up its model with `hermes acp --setup`.',
		entry: 'hermes',
	},
];

export function codingHarnesses(): CodingHarnessEntry[] {
	return AGENTS.map((agent) => ({
		info: {
			id: agent.id,
			name: agent.title,
			description: agent.description,
			provider: { id: agent.id, name: agent.title },
			...(agent.setup ? { setup: agent.setup } : {}),
			...(agent.apiKeyUrl ? { apiKeyUrl: agent.apiKeyUrl } : {}),
		},
		protocol: 'sdk',
		agent,
		...(agent.authentication ? { authentication: agent.authentication } : {}),
		...(agent.default ? { default: agent.default } : {}),
		credentialKey: `${agent.id}:agent`,
	}));
}
