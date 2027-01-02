import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { excludedFolders } from '../../workspaces/excluded';
import type { Config } from '../types';
import { debugNote } from './debug';

const MAX_LISTED = 200;

export async function addFilesystemPrompt(config: Config, prompt: string): Promise<string> {
	const root = path.resolve(config.location);
	const paths: string[] = [];
	let entries: Dirent[] = [];
	let unavailable = false;
	try {
		entries = await fs.readdir(root, { withFileTypes: true });
	} catch {
		unavailable = true;
	}

	const excluded = excludedFolders(config.workspace.id);
	const left = new Set(excluded.map((folder) => folder.normalize()));
	for (const entry of entries)
		if (!left.has(path.join(root, entry.name).normalize())) paths.push(entry.isDirectory() ? `${entry.name}/` : entry.name);

	paths.sort();

	prompt += '\n\n## Agent filesystem';
	prompt += `\nRoot directory: ${JSON.stringify(root)}`;
	prompt +=
		'\nThe <root_listing> below was taken at the start of the run and contains path names only, not file contents. Files created since then are not listed.';
	prompt +=
		'\nOnly files and folders directly inside the root directory are listed; the list does not limit which paths tools can reach. Folder names end with `/`.';
	prompt +=
		'\nWrite relative paths for task files in this root unless the user asks for another location.';
	prompt += `\nMedia generation, recorder, and browser screenshot or PDF tools save to Library by default: ${JSON.stringify(config.workspace.library)}. Leave their \`directory\` argument unset; set it only when the user asks for a specific save location.`;
	if (excluded.length)
		prompt += `\nThe user excluded these folders from this workspace: ${JSON.stringify(excluded)}. No tool or command reads or changes them, and they are left out of the list below. When a task needs one of them, tell the user instead of trying another way.`;
	prompt += debugNote();
	prompt += '\n<root_listing>';
	if (paths.length === 0 && !unavailable) prompt += '\n- (empty)';
	for (const filePath of paths.slice(0, MAX_LISTED)) prompt += `\n- ${JSON.stringify(filePath)}`;
	if (paths.length > MAX_LISTED)
		prompt += `\n- (${paths.length - MAX_LISTED} more entries left out; list the folder to see them)`;
	if (unavailable) prompt += '\n- "." (unavailable)';
	return `${prompt}\n</root_listing>`;
}
