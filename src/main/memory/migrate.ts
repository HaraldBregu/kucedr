import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Config } from '../agent/types';
import { atomicWrite } from '../shared/atomic_write';
import { memoryPath, MEMORY_FILE } from './path';

export async function migrateWorkspaceMemory(config: Config): Promise<void> {
	const legacy = path.join(path.resolve(config.location), MEMORY_FILE);
	const target = memoryPath();
	if (legacy === target) return;
	// The workspace folder is writable by sandboxed commands, so the legacy file is taken once, at
	// the first run after the upgrade, and never through a link: later it could be anyone's.
	const marker = path.join(path.dirname(target), MIGRATED_MARKER);
	try {
		await fs.access(marker);
		return;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	await fs.mkdir(path.dirname(target), { recursive: true });
	const legacyContent = await readLegacy(legacy);
	if (legacyContent !== undefined) await merge(legacy, target, legacyContent);
	await fs.writeFile(marker, '', { mode: 0o600 });
}

const MIGRATED_MARKER = '.legacy-memory-migrated';

async function readLegacy(legacy: string): Promise<string | undefined> {
	let handle;
	try {
		handle = await fs.open(legacy, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === 'ENOENT' || code === 'ELOOP' || code === 'EMLINK') return undefined;
		throw error;
	}
	try {
		return (await handle.stat()).isFile() ? await handle.readFile('utf8') : undefined;
	} finally {
		await handle.close();
	}
}

async function merge(legacy: string, target: string, legacyContent: string): Promise<void> {
	let targetExists = true;
	try {
		await fs.access(target);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		targetExists = false;
	}
	if (!targetExists) {
		try {
			await fs.rename(legacy, target);
			return;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
		}
	}
	let current = '';
	try {
		current = await fs.readFile(target, 'utf8');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	if (!current) {
		await atomicWrite(target, legacyContent);
	} else if (legacyContent.trim() && !current.includes(legacyContent.trim())) {
		const separator = current.endsWith('\n') ? '\n' : '\n\n';
		await atomicWrite(target, `${current}${separator}${legacyContent}`);
	}
	await fs.unlink(legacy);
}
