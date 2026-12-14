import type { Config } from '../types';
import { workspacePath } from './system_workspace_path';

export async function addWorkspacePrompt(config: Config, prompt: string): Promise<string> {
	const resolvedWorkspacePath = workspacePath(config);

	prompt += '\n\n## Workspace';
	prompt += `\nYour workspace directory: ${JSON.stringify(resolvedWorkspacePath)}`;
	prompt +=
		'\nIt is also your working directory for task files unless the user names another directory.';

	return prompt;
}
