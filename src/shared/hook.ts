export const HOOK_PATH = '/hook/';
export const TERMINAL_HOOK_PREFIX = 'terminal-';

export function hookUrl(port: number, id: string): string {
	return `http://127.0.0.1:${port}${HOOK_PATH}${id}`;
}
