import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface VerifyResult {
	readonly ok: boolean;
	readonly files: number;
	readonly logEntries: number;
	readonly problems: readonly string[];
}

const sha256 = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');

// Checks a Kucedr evidence bundle: every file against manifest.json, each capture against its own
// record, and the case log's hash chain. The app runs the same check (src/main/case/check.ts).
export function verifyBundle(directory: string): VerifyResult {
	const problems: string[] = [];
	const manifestFile = path.join(directory, 'manifest.json');
	if (!existsSync(manifestFile)) return { ok: false, files: 0, logEntries: 0, problems: ['manifest.json is missing.'] };
	const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as { files: Record<string, string> };
	for (const [relative, expected] of Object.entries(manifest.files)) {
		const file = path.join(directory, relative);
		if (path.relative(directory, file).startsWith('..')) problems.push(`${relative}: outside the bundle.`);
		else if (!existsSync(file)) problems.push(`${relative}: missing.`);
		else if (sha256(readFileSync(file)) !== expected) problems.push(`${relative}: changed since the bundle was made.`);
		if (relative.startsWith('captures/') && relative.endsWith('.json') && existsSync(file)) {
			const record = JSON.parse(readFileSync(file, 'utf8')) as { file?: string; sha256?: string };
			const captured = record.file && path.join(directory, 'captures', record.file);
			if (captured && existsSync(captured) && sha256(readFileSync(captured)) !== record.sha256)
				problems.push(`captures/${record.file}: does not match the hash taken when it was captured.`);
		}
	}
	const logFile = path.join(directory, 'case-log.jsonl');
	const entries = existsSync(logFile)
		? readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>)
		: [];
	let prev = '0'.repeat(64);
	for (const [index, entry] of entries.entries()) {
		const { hash, ...body } = entry;
		if (entry.prev !== prev || entry.seq !== index + 1 || hash !== sha256(JSON.stringify(body))) {
			problems.push(`case-log.jsonl: the chain breaks at entry ${index + 1}.`);
			break;
		}
		prev = String(hash);
	}
	return { ok: problems.length === 0, files: Object.keys(manifest.files).length, logEntries: entries.length, problems };
}
