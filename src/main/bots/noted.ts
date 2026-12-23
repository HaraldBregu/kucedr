import { readFileSync } from 'node:fs';
import path from 'node:path';

const LINES = 200;
// On Windows a program's whole command line, with the prompt this goes into, has 32,767 characters.
const BYTES = process.platform === 'win32' ? 8_000 : 25_000;

// The text of a bot's notes folder for an agent's prompt: the start of MEMORY.md, as Claude Code loads it, and sessions.md
// without the line of the session it is for. index: false leaves MEMORY.md out, for Claude Code, which loads it itself.
export function noted(folder: string, session?: string, index = true): string {
	const read = (name: string): string => {
		try {
			return readFileSync(path.join(folder, name), 'utf8');
		} catch {
			return '';
		}
	};
	const memory = index ? read('MEMORY.md').split('\n').slice(0, LINES).join('\n').slice(0, BYTES).trim() : '';
	const sessions = read('sessions.md')
		.split('\n')
		.filter((line) => line.startsWith('- ') && !(session && line.includes(`chat ${session}:`)))
		.join('\n');
	return [memory && `### MEMORY.md\n${memory}`, sessions && `### sessions.md\n${sessions}`].filter(Boolean).join('\n\n');
}
