import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { BundleCheck } from '../../shared/case';
import { checkChain } from './log';

const sha256 = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex');

// Recomputes every file's hash against the manifest, each capture against its own record, and the
// case log's chain. The same check is `kucedr verify` in the CLI (packages/cli/src/verify.ts).
export function checkBundle(directory: string): BundleCheck {
	const problems: string[] = [];
	const manifestFile = path.join(directory, 'manifest.json');
	if (!existsSync(manifestFile)) return { ok: false, files: 0, logEntries: 0, problems: ['manifest.json is missing.'] };
	const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as { files: Record<string, string> };
	for (const [relative, expected] of Object.entries(manifest.files)) {
		const file = path.join(directory, relative);
		if (path.relative(directory, file).startsWith('..')) problems.push(`${relative}: outside the bundle.`);
		else if (!existsSync(file)) problems.push(`${relative}: missing.`);
		else if (sha256(file) !== expected) problems.push(`${relative}: changed since the bundle was made.`);
		if (relative.endsWith('.json') && relative.startsWith('captures/') && existsSync(file)) {
			const record = JSON.parse(readFileSync(file, 'utf8')) as { file?: string; sha256?: string };
			const captured = record.file && path.join(directory, 'captures', record.file);
			if (captured && existsSync(captured) && sha256(captured) !== record.sha256)
				problems.push(`captures/${record.file}: does not match the hash taken when it was captured.`);
		}
	}
	const logFile = path.join(directory, 'case-log.jsonl');
	const entries = existsSync(logFile)
		? readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>)
		: [];
	const chain = checkChain(entries);
	if (!chain.ok) problems.push(`case-log.jsonl: the chain breaks at entry ${chain.brokenAt}.`);
	return { ok: problems.length === 0, files: Object.keys(manifest.files).length, logEntries: entries.length, problems };
}
