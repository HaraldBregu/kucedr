import fs from 'node:fs/promises';
import path from 'node:path';

import { workspaceFileType } from '../../shared/workspace';
import { MAX_TEXT_BYTES } from './text';
import { resolveWorkspaceFile } from './workspace';

const documentKinds = new Set(['markdown', 'mermaid', 'excalidraw', 'tldraw', 'text']);

export async function cleanWorkspaceAssets(
	root: string,
	documentPath: string,
	trash: (filePath: string) => Promise<void>
): Promise<number> {
	const resolvedRoot = await fs.realpath(root);
	const resolvedDocument = await resolveWorkspaceFile(root, documentPath);
	const directory = path.join(path.dirname(resolvedDocument), 'assets');
	const stats = await fs.lstat(directory).catch(() => null);
	if (!stats?.isDirectory()) return 0;
	const resolvedDirectory = await resolveWorkspaceFile(root, directory);
	const assets = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
	const unused = new Set(assets.filter((asset) => asset.isFile()).map((asset) => asset.name));
	const entries = await fs.readdir(resolvedRoot, { recursive: true, withFileTypes: true });
	for (const entry of entries) {
		if (!unused.size) break;
		const { kind } = workspaceFileType(entry.name);
		if (!entry.isFile() || !documentKinds.has(kind)) continue;
		if (/(^|[\\/])(\.git|node_modules)([\\/]|$)/.test(path.relative(resolvedRoot, entry.parentPath))) continue;
		const filePath = path.join(entry.parentPath, entry.name);
		if (kind === 'text' && (await fs.stat(filePath)).size > MAX_TEXT_BYTES) continue;
		const content = (await fs.readFile(filePath, 'utf8')).replaceAll('\\', '');
		const decoded = content.replace(/(?:%[\da-f]{2})+/gi, (run) => {
			try {
				return decodeURIComponent(run);
			} catch {
				return run;
			}
		});
		const text = `${content}\n${decoded}`.replaceAll('&amp;', '&').normalize().toLowerCase();
		for (const name of unused) if (text.includes(name.normalize().toLowerCase())) unused.delete(name);
	}
	let removed = 0;
	for (const name of unused) {
		const assetPath = path.join(directory, name);
		if ((await fs.realpath(directory)) !== resolvedDirectory) break;
		await trash(assetPath);
		removed += 1;
	}
	return removed;
}
