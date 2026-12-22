import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { resolveWorkspaceFile } from './workspace';

// ponytail: relative Markdown links to files left behind are not rewritten
export async function transferWorkspaceEntry(
	root: string,
	sourcePath: string,
	targetRoot: string,
	mode: 'move' | 'copy',
	collision?: 'keep' | 'replace'
): Promise<'done' | 'exists'> {
	const resolvedRoot = await fs.realpath(root);
	const resolvedSource = await resolveWorkspaceFile(root, sourcePath);
	if (path.resolve(resolvedRoot, sourcePath) !== resolvedSource) {
		throw new Error('Workspace symlinks cannot be moved.');
	}
	if (resolvedSource === resolvedRoot) throw new Error('The workspace root cannot be moved.');

	const sourceStats = await fs.stat(resolvedSource);
	if (!sourceStats.isFile() && !sourceStats.isDirectory()) {
		throw new Error('Workspace path is not a file or folder.');
	}

	const resolvedTarget = await fs.realpath(targetRoot);
	const inside = (parent: string, child: string): boolean => {
		const relative = path.relative(parent, child);
		return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
	};
	if (inside(resolvedRoot, resolvedTarget) || inside(resolvedTarget, resolvedRoot)) {
		throw new Error('Choose another workspace.');
	}

	const exists = async (candidate: string): Promise<boolean> => {
		try {
			await fs.lstat(candidate);
			return true;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
			return false;
		}
	};
	let targetPath = path.join(resolvedTarget, path.basename(resolvedSource));
	let replaced = '';
	if (await exists(targetPath)) {
		if (collision === 'replace') {
			replaced = path.join(resolvedTarget, `.${randomUUID()}`);
			await fs.rename(targetPath, replaced);
		} else if (collision === 'keep') {
			const extension = sourceStats.isFile() ? path.extname(resolvedSource) : '';
			const baseName = path.basename(resolvedSource, extension);
			for (let index = 1; await exists(targetPath); index += 1) {
				const suffix = index === 1 ? ' copy' : ` copy ${index}`;
				targetPath = path.join(resolvedTarget, `${baseName}${suffix}${extension}`);
			}
		} else {
			return 'exists';
		}
	}

	let copied = mode === 'copy';
	try {
		if (!copied) {
			try {
				await fs.rename(resolvedSource, targetPath);
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
				copied = true;
			}
		}
		if (copied) await fs.cp(resolvedSource, targetPath, { recursive: true, errorOnExist: true, force: false, verbatimSymlinks: true });
	} catch (error) {
		await fs.rm(targetPath, { recursive: true, force: true });
		if (replaced) await fs.rename(replaced, targetPath);
		throw error;
	}
	if (replaced) await fs.rm(replaced, { recursive: true });
	if (copied && mode === 'move') await fs.rm(resolvedSource, { recursive: true });
	return 'done';
}
