import { isUtf8 } from 'node:buffer';
import fs from 'node:fs/promises';
import path from 'node:path';

import { workspaceFileType } from '../../shared/workspace';
import { atomicWrite } from '../shared/atomic_write';
import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

export async function moveWorkspaceEntry(
	root: string,
	sourcePath: string,
	destinationDirectoryPath: string
): Promise<string> {
	const resolvedRoot = await fs.realpath(root);
	const resolvedSource = await resolveWorkspaceFile(root, sourcePath);
	if (path.resolve(resolvedRoot, sourcePath) !== resolvedSource) {
		throw new Error(phrase('symlinkMove'));
	}
	if (resolvedSource === resolvedRoot) throw new Error(phrase('rootMove'));

	const sourceStats = await fs.stat(resolvedSource);
	if (!sourceStats.isFile() && !sourceStats.isDirectory()) {
		throw new Error(phrase('notFileOrFolder'));
	}

	const resolvedDestination = await resolveWorkspaceFile(root, destinationDirectoryPath || '.');
	if (path.resolve(resolvedRoot, destinationDirectoryPath || '.') !== resolvedDestination) {
		throw new Error(phrase('symlinkDestination'));
	}
	const destinationStats = await fs.stat(resolvedDestination);
	if (!destinationStats.isDirectory()) throw new Error(phrase('moveNotFolder'));

	if (sourceStats.isDirectory()) {
		const relativeDestination = path.relative(resolvedSource, resolvedDestination);
		if (
			!relativeDestination ||
			(!relativeDestination.startsWith(`..${path.sep}`) &&
				relativeDestination !== '..' &&
				!path.isAbsolute(relativeDestination))
		) {
			throw new Error(phrase('moveIntoSelf'));
		}
	}

	const targetPath = path.join(resolvedDestination, path.basename(resolvedSource));
	if (targetPath === resolvedSource) {
		return path.relative(resolvedRoot, resolvedSource).split(path.sep).join('/');
	}

	try {
		await fs.lstat(targetPath);
		throw new Error(phrase('itemExists', { destination: path.basename(resolvedSource) }));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}

	await fs.rename(resolvedSource, targetPath);
	if (sourceStats.isFile() && workspaceFileType(targetPath).kind === 'markdown') {
		const bytes = await fs.readFile(targetPath);
		const content = bytes.toString('utf8');
		const encoded = (directory: string): string =>
			`/${directory
				.split(path.sep)
				.map((part) => encodeURIComponent(part).replace(/[()]/g, (bracket) => (bracket === '(' ? '%28' : '%29')))
				.join('/')}`;
		const from = encoded(path.dirname(resolvedSource));
		const to = encoded(resolvedDestination);
		const moved = (target: string): string =>
			path.posix.join(path.posix.relative(to, path.posix.join(from, path.posix.dirname(target))), path.posix.basename(target));
		const rewritten = content.replace(
			/(`{3,}|~{3,})[\s\S]*?(?:\1|$)|(`{1,2})(?!`)[^\n]*?\2|(\]\(<?)([^)\s]+)/g,
			(match, _fence, _code, prefix?: string, link?: string) =>
				!prefix || !link || /^([a-z][a-z\d+.-]*:|\/|#)/i.test(link) ? match : `${prefix}${link.replace(/^[^?#]+/, moved)}`
		);
		if (rewritten !== content && isUtf8(bytes)) await atomicWrite(targetPath, rewritten, undefined, sourceStats.mode & 0o7777);
	}
	return path.relative(resolvedRoot, targetPath).split(path.sep).join('/');
}
