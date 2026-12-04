import type { AcpLaunch } from './harness/types';

// From the ACP registry (cdn.agentclientprotocol.com/registry/v1/latest/registry.json, 2026-12-04).
// Only agents the user installed are run: nothing is downloaded.
export const ACP_AGENTS: readonly (AcpLaunch & { readonly id: string; readonly name: string })[] = [
	{
		id: 'claude-acp',
		name: 'Claude Agent',
		command: 'claude-agent-acp',
		args: [],
		install: 'npm install -g @agentclientprotocol/claude-agent-acp',
	},
	{ id: 'opencode', name: 'OpenCode', command: 'opencode', args: ['acp'], install: 'https://opencode.ai' },
	{ id: 'cline', name: 'Cline', command: 'cline', args: ['--acp'], install: 'npm install -g cline' },
	{
		id: 'pi-acp',
		name: 'Pi',
		command: 'pi-acp',
		args: [],
		install: 'npm install -g pi-acp @earendil-works/pi-coding-agent',
	},
	{ id: 'cursor', name: 'Cursor', command: 'cursor-agent', args: ['acp'], install: 'https://cursor.com/cli' },
	{
		id: 'grok-build',
		name: 'Grok Build',
		command: 'grok',
		args: ['agent', 'stdio'],
		install: 'npm install -g @xai-official/grok',
	},
	{ id: 'devin', name: 'Devin', command: 'devin', args: ['acp'], install: 'https://docs.devin.ai/cli' },
	{
		id: 'factory-droid',
		name: 'Factory Droid',
		command: 'droid',
		args: ['exec', '--output-format', 'acp-daemon'],
		env: { DROID_DISABLE_AUTO_UPDATE: 'true', FACTORY_DROID_AUTO_UPDATE_ENABLED: 'false' },
		install: 'npm install -g droid',
	},
	// Not in the ACP registry; `omp acp` is from the Oh My Pi README.
	{ id: 'oh-my-pi', name: 'Oh My Pi', command: 'omp', args: ['acp'], install: 'https://omp.sh' },
];
