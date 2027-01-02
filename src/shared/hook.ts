export const HOOK_PATH = '/hook/';
export const TERMINAL_HOOK_PREFIX = 'terminal-';
// What the app's own tools for a bot are called as a server of tools in its coding agent.
export const TOOLS_SERVER = 'kucedr';

export function hookUrl(port: number, id: string): string {
	return `http://127.0.0.1:${port}${HOOK_PATH}${id}`;
}
