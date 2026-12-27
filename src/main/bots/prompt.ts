import { PLACEHOLDERS } from '../agent/system/placeholders';
import { RULES } from '../agent/system/rules';
import { addToolsPrompt } from '../agent/system/system_add_tools_prompt';
import type { Tool } from '../agent/types';

// A bot's own system prompt: its role, the few rules every agent keeps, and only the tools it was given.
export function buildBotPrompt(
	role: string,
	tools: readonly Tool[],
	listedTools: readonly Tool[],
	profile = ''
): string {
	let prompt = role;
	if (profile) prompt += `\n\n${profile.trim()}`;
	prompt += '\n\n## Rules';
	prompt += "\n- Do the work described above for the current request, using only your tools.";
	prompt +=
		"\n- Work in your folder, the root directory in the run context. Other folders need the user's approval unless they trusted them, and only a chat with the user can give it; when a call is refused, never reach the same place another way.";
	prompt += RULES.scope;
	prompt += RULES.plan;
	prompt +=
		'\n- A run ends after 100 tool calls or 100 model turns and what was not saved by then is lost. When the work is to be written to files, write each result as soon as you have it, not all at the end.';
	prompt += RULES.tools;
	prompt += RULES.dedicated;
	prompt += RULES.read;
	prompt += PLACEHOLDERS;
	if ([...tools, ...listedTools].some((tool) => tool.id === 'subagent')) prompt += RULES.subagent;
	prompt += RULES.success;
	prompt += RULES.checked;
	prompt += RULES.data;
	prompt += RULES.untrusted;
	return addToolsPrompt(prompt, tools, listedTools);
}
