import type { Config, Tool } from '../types';
import { addClockPrompt } from './clock';
import { addBasePrompt } from './system_add_base_prompt';
import { addFilesystemPrompt } from './system_add_filesystem_prompt';
import { addToolsPrompt } from './system_add_tools_prompt';
import { addWorkspacePrompt } from './system_add_workspace_prompt';
import { addCasePrompt } from './case';

export async function buildSystemPrompt(
	config: Config,
	tools: Tool[] = [],
	basePrompt?: string,
	contextMode: 'minimal' | 'workspace' = 'workspace',
	listedTools: Tool[] = tools,
	runContext = true,
	profile = ''
): Promise<string> {
	let prompt = basePrompt ?? addBasePrompt('', profile);
	if (basePrompt === undefined) {
		if (contextMode === 'workspace') prompt = await addWorkspacePrompt(config, prompt);
		prompt = addToolsPrompt(prompt, tools, listedTools);
	}
	if (runContext) prompt = await addFilesystemPrompt(config, prompt);
	prompt = addCasePrompt(prompt);
	return basePrompt === undefined && runContext ? addClockPrompt(prompt) : prompt;
}
