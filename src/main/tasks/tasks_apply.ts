import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveWorkspaceFile } from '../ipc/workspace';
import { unchanged, type TaskManifest } from './tasks_manifest';
import type { TaskProposalFile } from './tasks_types';

async function exists(target: string): Promise<boolean> {
	try {
		await fs.lstat(target);
		return true;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		return false;
	}
}

export async function apply(
	dir: string,
	root: string,
	manifest: TaskManifest,
	file: TaskProposalFile,
	hash: string
): Promise<boolean> {
	const realRoot = await fs.realpath(root);
	const source = path.join(dir, 'work', file.path);
	const stats = await fs.lstat(source);
	if (!stats.isFile()) return false;
	const content = await fs.readFile(source);
	if (createHash('sha256').update(content).digest('hex') !== hash) return false;
	const target = path.resolve(realRoot, file.path);
	if (file.status === 'modified') {
		const base = manifest[file.path];
		if (!base || (await resolveWorkspaceFile(root, file.path)) !== target) return false;
		if (!unchanged(await fs.stat(target), base)) return false;
		await fs.writeFile(target, content);
		await fs.chmod(target, stats.mode & 0o7777);
		return true;
	}
	if (await exists(target)) return false;
	let parent = path.dirname(file.path);
	while (parent !== '.' && !(await exists(path.resolve(realRoot, parent)))) parent = path.dirname(parent);
	if (parent !== '.') {
		if ((await resolveWorkspaceFile(root, parent)) !== path.resolve(realRoot, parent)) return false;
		if (!(await fs.stat(path.resolve(realRoot, parent))).isDirectory()) return false;
	}
	await fs.mkdir(path.dirname(target), { recursive: true });
	await fs.writeFile(target, content, { flag: 'wx' });
	await fs.chmod(target, stats.mode & 0o7777);
	return true;
}
