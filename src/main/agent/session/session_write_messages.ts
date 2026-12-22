import { randomUUID } from 'node:crypto';
import { constants, copyFileSync, existsSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { VaultError } from '../../vault/error';
import { readSealed } from '../../vault/read';
import { atomicWriteFile } from './session_atomic_write';
import { parseMessages } from './session_parse_messages';

const written = new Map<string, string>();

export function writeMessagesFile(filePath: string, backupPath: string, content: string): void {
	if (existsSync(filePath)) {
		if (written.get(filePath) === stamp(filePath)) {
			const temporaryPath = path.join(
				path.dirname(backupPath),
				`.${path.basename(backupPath)}.${randomUUID()}.tmp`
			);
			try {
				copyFileSync(filePath, temporaryPath, constants.COPYFILE_FICLONE);
				renameSync(temporaryPath, backupPath);
			} finally {
				if (existsSync(temporaryPath)) rmSync(temporaryPath, { force: true });
			}
		} else {
			try {
				const current = readSealed(filePath);
				if (parseMessages(current) !== undefined) atomicWriteFile(backupPath, current);
			} catch (error) {
				if (!(error instanceof VaultError && error.damaged)) throw error;
			}
		}
	}
	atomicWriteFile(filePath, content);
	written.set(filePath, stamp(filePath));
}

function stamp(filePath: string): string {
	const stat = statSync(filePath);
	return `${stat.mtimeMs}:${stat.size}`;
}
