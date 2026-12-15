import { AppWindow, Image as ImageIcon } from 'lucide-react';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../settings/pages/assistant/tools/groups';

// The main agent's media and application tools are replaced by the single-purpose ones only bots have (shared/bot_tools).
const MEDIA = [
	['Create image', 'create_image', 'Generates one to three images from instructions.'],
	['Create video', 'create_video', 'Generates a video from instructions.'],
	['Create sound', 'create_sound', 'Generates music or a sound effect from instructions.'],
] as const;

const APPLICATION = {
	titleKey: 'application',
	icon: AppWindow,
	tools: [
		['Show map', 'show_map', 'Opens a map of a place in the browser pane.'],
		['Script', 'script', 'Renders a plugin script\'s chart, drawing or view for the user.'],
		['Settings', 'settings', 'Reads the application settings.'],
		['Record microphone', 'record_microphone', 'Records audio from the microphone.'],
		['Record camera', 'record_camera', 'Records video from the camera.'],
		['Record screen', 'record_screen', 'Records the screen.'],
	],
} as const;

// System tools are not offered: memory (except in another user's task) and asking the user stay on for every bot, the profile is the main agent's.
// The skill tool follows the skills picked below, so it is not offered either.
// Search web is listed on its own in Settings, so it joins the web group here.
export const BOT_TOOL_GROUPS = [
	...ORDERED_AGENT_TOOL_GROUPS.filter((group) => group.titleKey !== 'system' && group.titleKey !== 'skills').map((group) =>
		group.titleKey === 'web'
			? { ...group, tools: [['Search web', 'search_web', 'Searches the web for current information.'] as const, ...group.tools] }
			: group.titleKey === 'media'
				? { ...group, icon: ImageIcon, tools: MEDIA }
				: group
	),
	APPLICATION,
];
