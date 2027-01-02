import { AppWindow, SquareTerminal } from '@kucedr/icons';
import { BOT_SPLITS } from '@shared/bot_splits';
import { BOT_TOOL_IDS } from '@shared/bot_tools';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../settings/pages/assistant/tools/groups';

type Item = readonly [label: string, id: string, description: string];

// A bot has one tool per function of each main tool, so each tool in a group is listed as its functions.
const functions = (id: string, item: Item): readonly Item[] => {
	const splits = BOT_SPLITS.filter((split) => split.of === id);
	return splits.length ? splits.map((split) => [split.label, split.id, split.editor] as const) : [item];
};

// System tools are not offered: memory (except in another user's task) and asking the user stay on for every bot, the profile is the main agent's.
// Neither is the task tool: the app's scheduled tasks are the main agent's, and a bot keeps its own background tasks with setup.
// The skill tool follows the skills picked below, so it is not offered either. The application tool, which the main agent has under system, is.
// Search web is listed on its own in Settings, so it joins the web group here.
export const BOT_TOOL_GROUPS = [
	...ORDERED_AGENT_TOOL_GROUPS.filter((group) => group.titleKey !== 'system' && group.titleKey !== 'skills' && group.titleKey !== 'tasks').map((group) => ({
		...group,
		tools: [
			...(group.titleKey === 'web' ? [['Search web', 'search_web', 'Searches the web for current information.'] as const] : []),
			...group.tools.flatMap((item) => functions(item[1], item)),
		].filter(([, id], index, all) => BOT_TOOL_IDS.includes(id) && all.findIndex((item) => item[1] === id) === index),
	})),
	{ titleKey: 'application', icon: AppWindow, tools: functions('application', ['Application', 'application', '']) },
	{ titleKey: 'terminal', icon: SquareTerminal, tools: functions('terminal', ['Terminal', 'terminal', '']) },
];
