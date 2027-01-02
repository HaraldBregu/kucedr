import { existsSync, lstatSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { isAppId } from './app_id';
import { appsRoot } from './app_root';
import { readAppManifestFromDirectory } from './app_read';
import { debugAppsStore } from './app_debug_store';
import { debugAppPaths } from './app_debug_paths';
import type { App } from './app_types';
import { phrase } from '../phrase';

export function addDebugApp(folderPath: string): App {
	const directory = path.resolve(folderPath.trim());
	const id = path.basename(directory);
	if (!folderPath.trim() || !path.isAbsolute(folderPath.trim())) {
		throw new Error(phrase('appFolderPath'));
	}
	if (!isAppId(id)) throw new Error('Invalid app folder name.');
	if (
		!existsSync(directory) ||
		lstatSync(directory).isSymbolicLink() ||
		!statSync(directory).isDirectory()
	) {
		throw new Error(phrase('appFolderMissing'));
	}
	const manifest = readAppManifestFromDirectory(directory);
	if (!manifest) {
		throw new Error(phrase('appManifestExpected'));
	}
	const entry = path.join(directory, ...manifest.metadata.entry.split('/'));
	if (!existsSync(entry) || !statSync(entry).isFile())
		throw new Error(phrase('appEntryMissing'));
	const resolvedEntry = realpathSync(entry);
	const relativeEntry = path.relative(realpathSync(directory), resolvedEntry);
	if (relativeEntry.startsWith(`..${path.sep}`) || path.isAbsolute(relativeEntry)) {
		throw new Error(phrase('appEntryOutside'));
	}
	const installedDirectory = path.join(appsRoot(), id);
	if (readAppManifestFromDirectory(installedDirectory)) {
		throw new Error(phrase('appIdTaken', { id }));
	}
	const paths = debugAppPaths();
	if (
		!paths.includes(directory) ||
		paths.some((value) => path.basename(value) === id && value !== directory)
	) {
		debugAppsStore.set('paths', [
			...paths.filter((value) => path.basename(value) !== id),
			directory,
		]);
	}
	return { id, ...manifest, debugPath: directory };
}
