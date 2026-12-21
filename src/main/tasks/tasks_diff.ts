import fs from 'node:fs/promises';
import path from 'node:path';
import { unified } from './tasks_unified';
import type { TaskProposalFile } from './tasks_types';

const MAX_FILE_BYTES = 200 * 1024;
const MAX_DIFF_CHARS = 20_000;

export async function diff(
	dir: string,
	source: string,
	files: TaskProposalFile[],
	limit = MAX_DIFF_CHARS
): Promise<{ diff: string; truncated: boolean }> {
	const parts: string[] = [];
	let size = 0;
	for (const file of files) {
		if (size >= limit) break;
		const after = await fs.readFile(path.join(dir, 'work', file.path));
		const before =
			file.status === 'added' ? Buffer.alloc(0) : await fs.readFile(path.join(source, file.path)).catch(() => Buffer.alloc(0));
		const text =
			Math.max(after.length, before.length) > MAX_FILE_BYTES || after.includes(0) || before.includes(0)
				? `Binary or large file ${file.path} ${file.status}`
				: unified(file.path, before.toString('utf8'), after.toString('utf8'), file.status === 'added');
		parts.push(text);
		size += text.length;
	}
	const joined = parts.join('\n');
	return { diff: joined.slice(0, limit), truncated: parts.length < files.length || joined.length > limit };
}
