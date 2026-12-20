import { randomUUID } from 'node:crypto';
import { chmodSync, type Dirent, readdirSync, readFileSync, renameSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../agent/session/session_atomic_write';
import { userDataLocation } from '../shared/user_data_location';
import { MAGIC } from './magic';
import { sealLine } from './seal_line';
import { isVaultEnabled } from './state';
import { unseal } from './unseal';
import { unsealLine } from './unseal_line';
import { SESSION_RUN_FILE } from '../agent/session/session_types';
import { settingsLocation } from '../shared/settings_location';
import { BROWSER_FILES } from '../browser/stores';
import { IDENTITY_FILE, SOUL_FILE, USER_FILE } from '../agent/system/system_types';
import { maskFile } from '../mask/settings';
import { pickedStore } from '../attachments/store';
import { usesFile } from '../agent/permissions/uses';

export function convertVault(): void {
	const convert = (
		directory: string,
		deep: boolean,
		covered: (file: string) => 'file' | 'lines' | undefined
	): void => {
		let entries: Dirent[];
		try {
			entries = readdirSync(directory, { withFileTypes: true });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
			throw error;
		}
		const times = statSync(directory);
		let changed = false;
		for (const entry of entries) {
			if (entry.name.startsWith('.')) continue;
			const file = path.join(directory, entry.name);
			if (entry.isDirectory() && deep) convert(file, deep, covered);
			const mode = entry.isFile() ? covered(file) : undefined;
			if (!mode) continue;
			const raw = readFileSync(file);
			const stats = statSync(file);
			if (mode === 'lines') {
				const text = raw.toString('utf8');
				const next = text
					.split('\n')
					.map((line) => (line ? sealLine(unsealLine(line)) : line))
					.join('\n');
				if (next === text) continue;
				const temporary = path.join(directory, `.${entry.name}.${randomUUID()}.tmp`);
				writeFileSync(temporary, next, 'utf8');
				renameSync(temporary, file);
			} else {
				if (raw.subarray(0, MAGIC.length).equals(MAGIC) === isVaultEnabled()) continue;
				atomicWriteFile(file, unseal(raw));
			}
			// Chat lists sort by these times, so a rewrite must not reorder them.
			utimesSync(file, stats.atime, stats.mtime);
			chmodSync(file, stats.mode);
			changed = true;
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
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
			throw error;
		}
	};
	const memory = (directory: string): void => {
		for (const folder of [directory, ...folders(path.join(directory, 'bots'))])
			convert(folder, false, (file) => (file.endsWith('.md') ? 'file' : undefined));
	};
	convert(path.join(data, 'sessions'), true, (file) =>
		path.basename(file) === SESSION_RUN_FILE ? 'lines' : 'file'
	);
	memory(path.join(data, 'memory'));
	convert(path.join(data, 'system'), false, named(IDENTITY_FILE, SOUL_FILE, USER_FILE));
	convert(settingsLocation(), false, named(path.basename(maskFile), path.basename(pickedStore())));
	convert(settingsLocation(), false, (file) =>
		path.basename(file) === path.basename(usesFile()) ? 'lines' : undefined
	);
	convert(path.join(data, 'attachments'), true, () => 'file');
	convert(path.join(data, 'logs', 'runs'), false, () => 'file');
	convert(path.join(data, 'logs', 'events'), false, () => 'lines');
	convert(path.join(data, 'browser'), true, named(...Object.values(BROWSER_FILES), `${BROWSER_FILES.library}.bak`, `${BROWSER_FILES.passwords}.bak`));
	convert(path.join(data, 'coder', 'sessions', 'records'), false, coder);
	convert(path.join(data, 'coder', 'workspaces'), true, (file) =>
		path.basename(path.dirname(file)) === 'sessions' ? coder(file) : undefined
	);
	for (const sealed of folders(path.join(data, 'sealed'))) {
		memory(path.join(sealed, 'memory'));
		convert(sealed, false, (file) => (path.basename(file) === 'log.jsonl' ? 'lines' : undefined));
	}
}
