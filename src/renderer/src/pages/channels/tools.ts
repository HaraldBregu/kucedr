import { isAgentToolAllowedForProfile, isAgentToolConfigurable } from '@shared/agent_tools';
import { ORDERED_AGENT_TOOL_GROUPS } from '@/pages/settings/pages/assistant/tools/groups';

// The built-in tools of a main chat that a channel's chat can go without; the skill tool follows the skills picked, and the single
// functions of the bot tool belong to bots.
export const CHANNEL_TOOLS = ORDERED_AGENT_TOOL_GROUPS.flatMap((group) =>
	[...(group.titleKey === 'web' ? [['Search web', 'search_web', 'Searches the web.'] as const] : []), ...group.tools]
		.filter(([, id]) => id !== 'skill' && !id.startsWith('bot_') && isAgentToolAllowedForProfile('chat', { kind: 'builtin', id }) && isAgentToolConfigurable({ kind: 'builtin', id }))
		.map(([name, id, description]) => ({ name, id, description }))
);
