import fs from 'node:fs/promises';

import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { resolveWorkspaceFile } from './workspace';

export const MAX_TEXT_BYTES = 10 * 1024 * 1024;

export async function readWorkspaceTextFile(root: string, filePath: string): Promise<string> {
	const resolvedPath = await resolveWorkspaceFile(root, filePath);
	const stats = await fs.stat(resolvedPath);
	if (!stats.isFile()) throw new Error('Workspace path is not a file.');
	if (stats.size > MAX_TEXT_BYTES) {
		throw new Error(
			(loadTranslations(getLanguage(), 'main') as unknown as { workspaceSidebar: Record<string, string> })
				.workspaceSidebar.fileTooLarge
		);
	}
	const content = await fs.readFile(resolvedPath);
	if (content.includes(0)) throw new Error('This binary file cannot be displayed as code.');
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(content);
	} catch {
		throw new Error('This binary file cannot be displayed as code.');
	}
}
