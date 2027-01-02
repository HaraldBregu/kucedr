import fs from 'node:fs/promises';
import path from 'node:path';
import { TASKS_STORE_MARKER } from '../agent/agent_profile_tasks_storage';
import { VaultError } from '../vault/error';
import { LINE_PREFIX } from '../vault/seal_line';
import { unseal } from '../vault/unseal';
import { unsealLine } from '../vault/unseal_line';
import { phrase } from '../phrase';

export interface DataArchiveFile {
	path: string;
	bytes: number;
	encoding: 'base64';
	data: string;
}

type ArchiveEdit = (name: string, content: Buffer) => Buffer | undefined;

export class DataArchive {
	private readonly entries: DataArchiveFile[] = [];

	async addFile(filePath: string, archivePath: string, edit?: ArchiveEdit): Promise<void> {
		let stats;
		try {
			stats = await fs.lstat(filePath);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
			throw error;
		}
		if (stats.isSymbolicLink()) throw new Error(phrase('exportSymlink', { archivePath }));
		if (!stats.isFile()) return;
		const content = readable(openedFile(await fs.readFile(filePath)), archivePath);
		const bytes = edit ? edit(path.basename(filePath), content) : content;
		if (!bytes) return;
		this.entries.push({
			path: archivePath.split(path.sep).join('/'),
			bytes: bytes.byteLength,
			encoding: 'base64',
			data: bytes.toString('base64'),
		});
	}

	async addTree(
		root: string,
		prefix: string,
		exclude: (name: string) => boolean = () => false,
		edit?: ArchiveEdit
	): Promise<void> {
		let entries;
		try {
			entries = await fs.readdir(root, { withFileTypes: true });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
			throw error;
		}
		for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
			const filePath = path.join(root, entry.name);
			const archivePath = path.join(prefix, entry.name);
			if (entry.isSymbolicLink()) throw new Error(phrase('exportSymlink', { archivePath }));
			if (entry.isDirectory()) await this.addTree(filePath, archivePath, exclude, edit);
			else if (entry.isFile() && !exclude(entry.name)) await this.addFile(filePath, archivePath, edit);
		}
	}

	addJson(archivePath: string, value: unknown): void {
		const data = Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
		this.entries.push({
			path: archivePath,
			bytes: data.byteLength,
			encoding: 'base64',
			data: data.toString('base64'),
		});
	}

	files(): DataArchiveFile[] {
		return this.entries.map((entry) => ({ ...entry }));
	}

	bytes(): number {
		return this.entries.reduce((total, entry) => total + entry.bytes, 0);
	}
}

function openedFile(raw: Buffer): Buffer {
	try {
		return unseal(raw);
	} catch (error) {
		if (error instanceof VaultError && error.damaged) return raw;
		throw error;
	}
}

function readable(bytes: Buffer, archivePath: string): Buffer {
	if (bytes.subarray(0, TASKS_STORE_MARKER.length).toString('latin1') === TASKS_STORE_MARKER)
		return opened(bytes, () =>
			unseal(Buffer.from(bytes.subarray(TASKS_STORE_MARKER.length).toString('latin1'), 'base64'))
		);
	if (!archivePath.endsWith('.jsonl') || !bytes.includes(LINE_PREFIX)) return bytes;
	const lines = bytes.toString('utf8').split('\n');
	return Buffer.from(lines.map((line) => opened(line, () => unsealLine(line))).join('\n'), 'utf8');
}

function opened<T>(sealed: T, open: () => T): T {
	try {
		return open();
	} catch {
		return sealed;
	}
}
