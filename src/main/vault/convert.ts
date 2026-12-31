import { randomUUID } from 'node:crypto';
import { chmodSync, type Dirent, readdirSync, readFileSync, renameSync, type Stats, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../agent/session/session_atomic_write';
import { userDataLocation } from '../shared/user_data_location';
import { VaultError } from './error';
import { MAGIC } from './magic';
import { LINE_PREFIX, sealLine } from './seal_line';
import { isVaultEnabled } from './state';
import { unseal } from './unseal';
import { unsealLine } from './unseal_line';
import { SESSION_RUN_FILE } from '../agent/session/session_types';
import { settingsLocation } from '../shared/settings_location';
import { BROWSER_FILES } from '../browser/stores';
import { IDENTITY_FILE, SOUL_FILE, USER_FILE } from '../agent/system/system_types';
import { maskFile } from '../mask/settings';
import { pickedStore } from '../attachments/store';
import { boardFile } from '../bots/board/file';
import { usesFile } from '../agent/permissions/uses';
import { pageDir } from '../tasks/tasks_page_dir';

export function convertVault(): void {
	const failures: unknown[] = [];
	const damaged = new Set<string>();
	const opened = <T>(file: string, open: () => T): T | undefined => {
		try {
			return open();
		} catch (error) {
			if (!(error instanceof VaultError && error.damaged)) throw error;
			damaged.add(file);
			return undefined;
		}
	};
	const rewrite = (file: string, mode: 'file' | 'lines'): boolean => {
		const raw = readFileSync(file);
		const stats = statSync(file);
		if (mode === 'lines') {
			const text = raw.toString('utf8');
			const next = text
				.split('\n')
				.map((line) => {
					if (!line || line.startsWith(LINE_PREFIX) === isVaultEnabled()) return line;
					const plain = opened(file, () => unsealLine(line));
					return plain === undefined ? line : sealLine(plain);
				})
				.join('\n');
			if (next === text) return false;
			const temporary = path.join(path.dirname(file), `.${randomUUID()}.tmp`);
			writeFileSync(temporary, next, 'utf8');
			renameSync(temporary, file);
		} else {
			if (raw.subarray(0, MAGIC.length).equals(MAGIC) === isVaultEnabled()) return false;
			const plain = opened(file, () => unseal(raw));
			if (plain === undefined) return false;
			atomicWriteFile(file, plain);
		}
		// Chat lists sort by these times, so a rewrite must not reorder them.
		utimesSync(file, stats.atime, stats.mtime);
		chmodSync(file, stats.mode);
		return true;
	};
	const convert = (
		directory: string,
		deep: boolean,
		covered: (file: string) => 'file' | 'lines' | undefined,
		hidden = false
	): void => {
		let entries: Dirent[];
		let times: Stats;
		try {
			entries = readdirSync(directory, { withFileTypes: true });
			times = statSync(directory);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') failures.push(error);
			return;
		}
		let changed = false;
		for (const entry of entries) {
			if (entry.name.startsWith('.') && !hidden) continue;
			const file = path.join(directory, entry.name);
			if (entry.isDirectory() && deep) convert(file, deep, covered, hidden);
			const mode = entry.isFile() ? covered(file) : undefined;
			if (!mode) continue;
			try {
				if (rewrite(file, mode)) changed = true;
			} catch (error) {
				failures.push(error);
			}
		}
		if (changed) utimesSync(directory, times.atime, times.mtime);
	};
	const data = userDataLocation();
	const named =
		(...names: string[]) =>
		(file: string) =>
			names.includes(path.basename(file)) ? ('file' as const) : undefined;
	const coder = (file: string) =>
		file.endsWith('.jsonl') ? ('lines' as const) : file.endsWith('.json') ? ('file' as const) : undefined;
	const folders = (directory: string): string[] => {
		try {
			return readdirSync(directory, { withFileTypes: true })
				.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
				.map((entry) => path.join(directory, entry.name));
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') failures.push(error);
			return [];
		}
	};
	const memory = (directory: string): void => {
		const bots = folders(path.join(directory, 'bots'));
		// A moved bot keeps what was in its new place under earlier-<time>. Its notes stay plain: coding programs read and write them.
		// One moved there again holds the one before it in turn.
		const kept = (folder: string): string[] =>
			folders(folder)
				.filter((found) => path.basename(found).startsWith('earlier-'))
				.flatMap((found) => [found, ...kept(found)]);
		const earlier = bots.flatMap(kept);
		for (const folder of [directory, ...bots, ...earlier]) {
			convert(folder, false, (file) => (file.endsWith('.md') ? 'file' : undefined));
			convert(path.join(folder, 'pages'), false, () => 'file');
		}
	};
	convert(path.join(data, 'sessions'), true, (file) =>
		path.basename(file) === SESSION_RUN_FILE ? 'lines' : 'file'
	);
	memory(path.join(data, 'memory'));
	convert(pageDir(), false, () => 'file');
	convert(path.join(data, 'system'), false, named(IDENTITY_FILE, SOUL_FILE, USER_FILE));
	convert(settingsLocation(), false, named(path.basename(maskFile), path.basename(pickedStore()), path.basename(boardFile())));
	convert(settingsLocation(), false, (file) =>
		path.basename(file) === path.basename(usesFile()) ? 'lines' : undefined
	);
	convert(path.join(data, 'attachments'), true, () => 'file', true);
	convert(path.join(data, 'logs', 'runs'), false, () => 'file');
	convert(path.join(data, 'logs', 'events'), false, () => 'lines');
	convert(path.join(data, 'browser'), true, (file) =>
		Object.values(BROWSER_FILES).some((name) => path.basename(file).startsWith(name)) ? 'file' : undefined
	);
	convert(path.join(data, 'coder', 'sessions'), false, named('activity.json', 'activity.json.corrupt'));
	convert(path.join(data, 'coder', 'sessions', 'records'), false, coder);
	convert(path.join(data, 'coder', 'workspaces'), true, (file) =>
		path.basename(path.dirname(file)) === 'sessions' ? coder(file) : undefined
	);
	for (const sealed of folders(path.join(data, 'sealed'))) {
		memory(path.join(sealed, 'memory'));
		convert(sealed, false, (file) => (path.basename(file) === 'log.jsonl' ? 'lines' : undefined));
	}
	for (const file of damaged)
		console.warn(`[vault] ${file} holds damaged encrypted data, which was kept as it is.`);
	if (failures.length) throw failures[0];
}
