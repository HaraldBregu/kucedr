import type { CodingHarnessInfo } from '../../shared/coding_types';
import type { AuthenticationType } from '../../shared/provider_types';

export interface CodingAgent {
	readonly id: string;
	readonly title: string;
	readonly description: string;
	/** The adapter the coder worker loads, by id. */
	readonly entry: string;
	/** The npm package of the program this agent runs; its installed version shows in Settings > Coding. */
	readonly program?: string;
	readonly authentication?: AuthenticationType;
	readonly setup?: 'model' | 'key';
	readonly providers?: readonly string[];
	readonly apiKeyUrl?: string;
	readonly default?: boolean;
	readonly features?: CodingHarnessInfo['features'];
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
		program: '@cline/sdk',
		authentication: 'oauth2',
		features: ['plan', 'worktree', 'retries'],
	},
	{
		id: 'pi',
		title: 'Pi',
		description:
			'Pi coding agent, run through its SDK. Sign in with a subscription account or a provider API key in Settings > Coding.',
		entry: 'pi',
		program: '@earendil-works/pi-coding-agent',
		authentication: 'oauth2',
		features: ['plan'],
	},
	{
		id: 'claude',
		title: 'Claude',
		description:
			'Claude Agent by Anthropic, run through the Claude Agent SDK. Sign in with a Claude account or an Anthropic API key in Settings > Coding.',
		entry: 'claude',
		program: '@anthropic-ai/claude-agent-sdk',
		authentication: 'oauth2',
		providers: ['anthropic'],
		features: ['plan', 'goal'],
	},
	{
		id: 'codex',
		title: 'Codex',
		description:
			'Codex by OpenAI, run through its app server in its sandbox. Sign in with a ChatGPT account or an OpenAI API key in Settings > Coding.',
		entry: 'codex',
		program: '@openai/codex',
		authentication: 'oauth2',
		providers: ['openai'],
		features: ['plan', 'goal'],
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
			...(agent.providers ? { providers: agent.providers } : {}),
			...(agent.features ? { features: agent.features } : {}),
		},
		protocol: 'sdk',
		agent,
		...(agent.authentication ? { authentication: agent.authentication } : {}),
		...(agent.default ? { default: agent.default } : {}),
		credentialKey: `${agent.id}:agent`,
	}));
}
