import { createRequire } from 'node:module';
import path from 'node:path';
import { acpAgent } from '../../../../../../src/main/coding/host/acp';
import type { AgentModule } from '../../../../../../src/main/coding/host/protocol';

// The claude-agent-acp adapter installed with this plugin, run as Node by Kucedr's own executable.
const adapter = (): string => {
	const manifest = createRequire(import.meta.url).resolve('@agentclientprotocol/claude-agent-acp/package.json');
	return path.join(path.dirname(manifest), 'dist', 'index.js');
};

// Claude Agent signs in with the Anthropic API key saved in Settings > Coding.
const agent = (apiKey?: string): AgentModule =>
	acpAgent({
		name: 'Claude Agent',
		command: process.execPath,
		args: [adapter()],
		env: { ELECTRON_RUN_AS_NODE: '1', ...(apiKey ? { ANTHROPIC_API_KEY: apiKey } : {}) },
		install: 'Reinstall the Anthropic plugin.',
	});

export default {
	run: (run, io) => agent(run.apiKey).run(run, io),
	check: async (home) => agent().check?.(home),
	catalog: async (home, apiKey) => ({
		...(apiKey ? { account: 'api_key' as const } : {}),
		models: (await agent(apiKey).catalog!(home)).models,
	}),
} satisfies AgentModule;
