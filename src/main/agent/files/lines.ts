import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { validateFilePath } from './validate';
import { decodeUtf8 } from './text';

export async function readLines(
	filePath: string,
	start: number,
	count: number | undefined,
	maxBytes: number,
	signal?: AbortSignal
): Promise<string> {
	signal?.throwIfAborted();
	const identities = validateFilePath(filePath);
	const selected = identities.at(-1);
	const handle = await open(
		filePath,
		constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
	);
	try {
		const stat = await handle.stat();
		if (!stat.isFile()) throw new Error(`Expected a regular file: ${filePath}`);
		if (stat.dev !== selected?.dev || stat.ino !== selected.ino)
			throw new Error(`File identity changed before reading: ${filePath}`);
		const tooLarge = (): Error => new Error(`Selected lines exceed the ${maxBytes}-byte limit: ${filePath}`);
		const lines: string[] = [];
		const buffer = Buffer.alloc(64 * 1024);
		let index = 0;
		let total = 0;
		let rest = '';
		while (true) {
			signal?.throwIfAborted();
			const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
			const parts = (rest + buffer.toString('latin1', 0, bytesRead)).split(/\r?\n|\r(?!\n|$)/);
			rest = parts.pop() ?? '';
			if (bytesRead === 0 && rest) parts.push(rest.replace(/\r$/, ''));
			for (const line of parts) {
				if (index++ < start) continue;
				total += line.length + 1;
				if (total > maxBytes) throw tooLarge();
				lines.push(decodeUtf8(Buffer.from(line, 'latin1'), filePath));
				if (lines.length === count) return lines.join('\n');
			}
			if (bytesRead === 0) return lines.join('\n');
			// One line can be longer than a string can hold: it is refused before its end, and not kept when it is only skipped.
			if (index < start) rest = rest.slice(-1);
			else if (total + rest.length > maxBytes) throw tooLarge();
		}
	} finally {
		await handle.close();
	}
}
