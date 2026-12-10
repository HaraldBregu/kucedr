import type { Config, Tool } from '../types';
import { addClockPrompt } from './clock';
import { addBasePrompt } from './system_add_base_prompt';
import { addFilesystemPrompt } from './system_add_filesystem_prompt';
import { pluginScripts } from '../../plugins';
import { addScriptsPrompt } from './system_add_scripts_prompt';
import { addSkillPrompt } from './system_add_skill_prompt';
import { addToolsPrompt } from './system_add_tools_prompt';
import { addWorkspacePrompt } from './system_add_workspace_prompt';
import { addCasePrompt } from './case';
import type { SkillInfo } from '../../../shared/skills_types';

export async function buildSystemPrompt(
	config: Config,
	tools: Tool[] = [],
	basePrompt?: string,
	contextMode: 'minimal' | 'workspace' = 'workspace',
	skills: readonly Pick<SkillInfo, 'name' | 'description'>[] = [],
	eligibleTools: Tool[] = tools,
	runContext = true
): Promise<string> {
	let prompt = basePrompt ?? addBasePrompt('');
	if (basePrompt === undefined) {
		prompt = addToolsPrompt(prompt, tools, eligibleTools);
		if (contextMode === 'workspace') prompt = await addWorkspacePrompt(config, prompt);
	}
	if (runContext) prompt = await addFilesystemPrompt(config, prompt);
	prompt = addCasePrompt(prompt);
	prompt = addSkillPrompt(prompt, skills);
	if (eligibleTools.some((tool) => tool.id === 'application')) {
		prompt = addScriptsPrompt(prompt, pluginScripts());
	}
	return basePrompt === undefined && runContext ? addClockPrompt(prompt) : prompt;
}
