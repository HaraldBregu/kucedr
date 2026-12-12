import { ORDERED_AGENT_TOOL_GROUPS } from '../../settings/pages/assistant/tools/groups';

// System tools (profile, memory, asking the user, the app) stay on for every bot and are not offered.
// The skill tool follows the skills picked below, so it is not offered either.
// Search web is listed on its own in Settings, so it joins the web group here.
export const BOT_TOOL_GROUPS = ORDERED_AGENT_TOOL_GROUPS.filter((group) => group.titleKey !== 'system' && group.titleKey !== 'skills').map((group) =>
	group.titleKey === 'web'
		? { ...group, tools: [['Search web', 'search_web', 'Searches the web for current information.'] as const, ...group.tools] }
		: group
);
