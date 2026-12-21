import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// The processes under a process, level by level: its children, then theirs, and so on. Empty on
// Windows, where taskkill walks the tree itself.
export async function processLevels(pid: number): Promise<number[][]> {
	if (process.platform === 'win32') return [];
	const { stdout } = await promisify(execFile)('ps', ['-A', '-o', 'pid=,ppid=']).catch(() => ({ stdout: '' }));
	const children = new Map<number, number[]>();
	for (const line of stdout.split('\n')) {
		const [child, parent] = line.trim().split(/\s+/).map(Number);
		if (child && parent) children.set(parent, [...(children.get(parent) ?? []), child]);
	}
	const levels: number[][] = [];
	for (let level = children.get(pid) ?? []; level.length; level = level.flatMap((id) => children.get(id) ?? []))
		levels.push(level);
	return levels;
}
