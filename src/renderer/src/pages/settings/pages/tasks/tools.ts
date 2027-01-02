import { isAgentToolAllowedForProfile } from '@shared/agent_tools';
import { ORDERED_AGENT_TOOL_GROUPS } from '../assistant/tools/groups';

export const TASK_TOOLS = ORDERED_AGENT_TOOL_GROUPS.filter((group) => group.titleKey !== 'tasks').flatMap(
	(group) =>
		[
			...(group.titleKey === 'web' ? [['Search web', 'search_web', 'Searches the web.'] as const] : []),
			...group.tools,
		]
			.filter(([, id]) => isAgentToolAllowedForProfile('tasks', { kind: 'builtin', id }))
			.map(([name, id, description]) => ({ name, id, description, icon: group.icon }))
);
