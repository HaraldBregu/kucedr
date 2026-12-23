import { botIds } from './bot_ids';

// Functions that are no use without another: a page action takes its refs from a snapshot, a script is found and read before it
// runs, a long command is followed with poll, a bot's coding agent waits for the answer of whoever sent it the task, and an opened
// terminal can be stopped.
const NEEDS: Readonly<Record<string, readonly string[]>> = {
	web_browser_click: ['web_browser_snapshot'],
	web_browser_type: ['web_browser_snapshot'],
	web_browser_hover: ['web_browser_snapshot'],
	web_browser_drag: ['web_browser_snapshot'],
	web_browser_select: ['web_browser_snapshot'],
	web_browser_fill: ['web_browser_snapshot'],
	script_load: ['script_list'],
	script_run: ['script_list', 'script_load'],
	bash: ['process_poll'],
	bot_send: ['bot_answer'],
	terminal_open: ['terminal_stop'],
};

// Picked tool ids with the functions they need.
export function withNeeds(ids: readonly string[]): string[] {
	return [...new Set(botIds(ids).flatMap((id) => [id, ...(NEEDS[id] ?? [])]))];
}
