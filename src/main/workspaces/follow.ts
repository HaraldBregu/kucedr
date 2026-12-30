import { rename } from 'node:fs/promises';
import path from 'node:path';
import { normalizePermissionsSchema } from '../agent/permissions/normalize_permissions_schema';
import { isPathWithin } from '../agent/permissions/permissions_path';
import { storePermissions } from '../agent/permissions/store';
import { storedPermissions } from '../agent/permissions/stored';
import { listenBots } from '../bots/listen';
import { phrase } from '../phrase';
import { realPath } from '../shared/real_path';
import { activate } from '../tasks/tasks_activate';
import { listSchedules } from '../tasks/tasks_list_schedules';
import { excludeFolders } from './exclude';
import { excludedFolders } from './excluded';
import type { Workspace } from './types';

// Excluded folders and blocked locations are kept by path: when Files renames or moves one, or a folder above it, they go with it.
export async function follow(workspace: Workspace, entry: string, next: string, move: () => Promise<string>, changed: () => void): Promise<string> {
	const from = realPath(path.resolve(workspace.files, entry));
	const excluded = excludedFolders(workspace.id);
	const { permissions } = normalizePermissionsSchema(storedPermissions(workspace));
	const blocked = [permissions.read, permissions.write, permissions.exec].flatMap(({ deny }) => deny);
	const inside = new Map<string, string>();
	for (const place of [...excluded, ...blocked.map((rule) => rule.root)]) {
		// A place that is a link counts as lying where the link is.
		const own = path.join(realPath(path.dirname(place)), path.basename(place));
		const held = [own, realPath(place)].find((file) => isPathWithin(from, file));
		if (held) inside.set(place, path.relative(from, held));
	}
	const rules = blocked.filter((rule) => inside.has(rule.root));
	const left = excluded.some((folder) => inside.has(folder));
	if (rules.length && /[*?[\]{}]/.test(next)) throw new Error(phrase('blockedPattern'));
	if (left && process.platform !== 'win32' && /[*?[\]]/.test(next)) throw new Error(phrase('excludedPattern'));
	const target = await move();
	const to = path.resolve(workspace.files, target);
	const followed = (place: string): string => (inside.has(place) ? path.join(to, inside.get(place)!) : place);
	try {
		for (const rule of rules) rule.root = followed(rule.root);
		if (left) excludeFolders(workspace.id, excluded.map(followed));
		if (rules.length) storePermissions(workspace, permissions);
	} catch (error) {
		await rename(to, from);
		if (left) excludeFolders(workspace.id, excluded);
		throw error;
	}
	if (left) {
		listSchedules().forEach(activate);
		listenBots();
	}
	if (inside.size) changed();
	return target;
}
