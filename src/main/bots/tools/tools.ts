import type { RuntimeEvent, Tool } from '../../agent/types';
import { mapTool } from './map';
import { mediaKindTool } from './media';
import { recordTool } from './record';
import { scriptTool } from './script';
import { settingsTool } from './settings';

// Every tool only bots have, in place of the main agent's media and application tools; ids in shared/bot_tools.
export function botOnlyTools(trace?: (event: RuntimeEvent) => void): Tool[] {
	return [
		mediaKindTool('image', trace),
		mediaKindTool('video', trace),
		mediaKindTool('sound', trace),
		mapTool,
		scriptTool,
		settingsTool,
		recordTool('microphone'),
		recordTool('camera'),
		recordTool('screen'),
	];
}
