import { platform } from '@/lib/platform';

// A path as a shell or a coding agent takes it in one piece: as it is when it has only plain characters, else in quotes.
export function quote(path: string): string {
	if (platform === 'win') return /^[\w./~+@%:\\-]+$/.test(path) ? path : `"${path}"`;
	return /^[\w./~+@%:-]+$/.test(path) ? path : `'${path.replaceAll("'", `'\\''`)}'`;
}
