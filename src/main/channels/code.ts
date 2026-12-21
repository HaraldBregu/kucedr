import { randomInt } from 'node:crypto';

export const linkCodes = new Map<string, { code: string; expires: number; tries: number }>();

/** A code the owner sends from the chat app within ten minutes to link that sender. */
export function linkCode(id: string): string {
	const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
	linkCodes.set(id, { code, expires: Date.now() + 10 * 60_000, tries: 0 });
	return code;
}
