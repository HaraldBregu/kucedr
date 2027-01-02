import { currentWorkspace } from '../workspaces/current';
import { library, type Library } from './library';
import { phrase } from '../phrase';

// Folders are paths such as "Work/Projects"; a bookmark with no folder sits at the top.
const inside = (folder: string | undefined, path: string): boolean =>
	folder !== undefined && (folder === path || folder.startsWith(`${path}/`));

export function folderName(name: string): string {
	const clean = name.replace(/\//g, '-').trim();
	if (!clean) throw new Error(phrase('bookmarkFolderName'));
	return clean.slice(0, 200);
}

// Every folder: the empty ones kept on their own, and each bookmark's folder with its parents.
export function bookmarkFolders(current: Library = library()): string[] {
	const all = new Set(current.folders ?? []);
	for (const { folder } of current.bookmarks)
		for (let at = folder; at; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : undefined) all.add(at);
	return [...all].sort((a, b) => a.localeCompare(b));
}

// What the last delete removed, with each bookmark's place, so it can be put back.
let removed: { workspace: string; items: { item: Library['bookmarks'][number]; index: number }[]; folders: string[] } | undefined;

function remove(test: (item: Library['bookmarks'][number]) => boolean, folders: (path: string) => boolean): void {
	const current = library();
	const items = current.bookmarks.flatMap((item, index) => (test(item) ? [{ item, index }] : []));
	const gone = (current.folders ?? []).filter(folders);
	removed = { workspace: currentWorkspace().id, items, folders: gone };
	library({
		...current,
		bookmarks: current.bookmarks.filter((item) => !test(item)),
		folders: (current.folders ?? []).filter((path) => !folders(path)),
	});
}

export function removeBookmarks(urls: readonly string[]): void {
	const set = new Set(urls);
	remove((item) => set.has(item.url), () => false);
}

export function deleteFolder(path: string): void {
	remove((item) => inside(item.folder, path), (folder) => inside(folder, path));
}

export function restoreBookmarks(): void {
	const last = removed;
	removed = undefined;
	if (!last || last.workspace !== currentWorkspace().id) return;
	const current = library();
	const bookmarks = [...current.bookmarks];
	for (const { item, index } of last.items)
		if (!bookmarks.some((other) => other.url === item.url)) bookmarks.splice(Math.min(index, bookmarks.length), 0, item);
	library({ ...current, bookmarks, folders: [...new Set([...(current.folders ?? []), ...last.folders])] });
}

export function moveBookmarks(urls: readonly string[], folder: string): void {
	const set = new Set(urls);
	const current = library();
	library({
		...current,
		bookmarks: current.bookmarks.map((item) => (set.has(item.url) ? { ...item, folder: folder || undefined } : item)),
	});
}

export function addFolder(parent: string, name: string): string {
	const path = parent ? `${parent}/${folderName(name)}` : folderName(name);
	const current = library();
	if (bookmarkFolders(current).includes(path)) throw new Error(phrase('bookmarkFolderExists'));
	library({ ...current, folders: [...(current.folders ?? []), path] });
	return path;
}

export function renameFolder(path: string, name: string): void {
	const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
	const next = parent ? `${parent}/${folderName(name)}` : folderName(name);
	if (next === path) return;
	const current = library();
	if (bookmarkFolders(current).includes(next)) throw new Error(phrase('bookmarkFolderExists'));
	const rename = (folder: string): string => (inside(folder, path) ? next + folder.slice(path.length) : folder);
	library({
		...current,
		bookmarks: current.bookmarks.map((item) => (item.folder ? { ...item, folder: rename(item.folder) } : item)),
		folders: (current.folders ?? []).map(rename),
	});
}
