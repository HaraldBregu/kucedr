import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import unzipper from 'unzipper';

import { resolveWorkspaceFile } from './workspace';
import { phrase } from '../phrase';

export async function archiveWorkspaceEntry(
	root: string,
	entryPath: string,
	action: 'compress' | 'extract',
	exportDirectory?: string
): Promise<string> {
	const resolvedRoot = await fs.realpath(root);
	const source = await resolveWorkspaceFile(root, entryPath);
	if (path.resolve(resolvedRoot, entryPath) !== source) {
		throw new Error(phrase('symlinkArchive'));
	}
	const sourceStats = await fs.stat(source);
	if (!sourceStats.isFile() && !sourceStats.isDirectory()) {
		throw new Error(phrase('notFileOrFolder'));
	}
	const relativePath = (target: string) => path.relative(resolvedRoot, target).split(path.sep).join('/');

	if (action === 'compress') {
		const sourceName = path.basename(source);
		const destinationDirectory = exportDirectory ?? path.dirname(source);
		let destination = path.join(destinationDirectory, `${sourceName}.zip`);
		for (let index = 2; ; index += 1) {
			try {
				await fs.access(destination);
				destination = path.join(destinationDirectory, `${sourceName} ${index}.zip`);
			} catch {
				break;
			}
		}

		await new Promise<void>((resolve, reject) => {
			const output = createWriteStream(destination, { flags: 'wx' });
			const archive = new ZipArchive({ zlib: { level: 9 } });
			output.on('close', resolve);
			output.on('error', reject);
			archive.on('error', (error: Error) => output.destroy(error));
			archive.pipe(output);
			if (sourceStats.isDirectory()) archive.directory(source, sourceName);
			else archive.file(source, { name: sourceName });
			archive.finalize().catch((error: Error) => output.destroy(error));
		}).catch(async (error: NodeJS.ErrnoException) => {
			if (error.code !== 'EEXIST') await fs.rm(destination, { force: true }).catch(() => undefined);
			throw error;
		});
		return exportDirectory ? destination : relativePath(destination);
	}

	if (!sourceStats.isFile() || path.extname(source).toLowerCase() !== '.zip') {
		throw new Error(phrase('zipOnly'));
	}
	const destinationDirectory = path.dirname(source);
	const archive = await unzipper.Open.file(source);
	const destinations = archive.files.map((entry) => {
		if (entry.type !== 'File' && entry.type !== 'Directory') {
			throw new Error(phrase('zipLinks'));
		}
		const destination = path.resolve(destinationDirectory, entry.path);
		const relativeDestination = path.relative(destinationDirectory, destination);
		if (
			relativeDestination === '..' ||
			relativeDestination.startsWith(`..${path.sep}`) ||
			path.isAbsolute(relativeDestination)
		) {
			throw new Error(phrase('zipOutside'));
		}
		return { destination, entry };
	});
	for (const { destination } of destinations) {
		for (let current = destination; current !== destinationDirectory; current = path.dirname(current)) {
			const stats = await fs.lstat(current).catch(() => null);
			if (stats?.isSymbolicLink()) throw new Error(phrase('symlinkExtract'));
		}
		try {
			await fs.access(destination);
			throw new Error(phrase('itemExists', { destination: path.basename(destination) }));
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	for (const { destination, entry } of destinations) {
		if (entry.type === 'Directory') {
			await fs.mkdir(destination, { recursive: true });
			continue;
		}
		await fs.mkdir(path.dirname(destination), { recursive: true });
		await new Promise<void>((resolve, reject) => {
			const output = createWriteStream(destination, { flags: 'wx' });
			output.on('close', resolve);
			output.on('error', reject);
			entry.stream().on('error', reject).pipe(output);
		});
	}
	return relativePath(destinationDirectory);
}
