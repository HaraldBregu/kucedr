import type { Block } from './track';

// Whether a command failed. One stopped with Ctrl+C, or ended by what read its output having read enough, did not.
export function failed({ code }: Block): boolean {
	return code !== undefined && ![0, 130, 141].includes(code);
}
