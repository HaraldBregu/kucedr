import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { BundleCheck } from '../../shared/case';
import { checkChain } from './log';
import { phrase } from '../phrase';

const sha256 = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');
const LITTER = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\._[^/]*)$/;

// Checks every file against the manifest, each capture and its record against what the chained case
// log recorded for it, the log's chain and its end, and each timestamp token against the entry it
// names; a token's signature is not checked. evidence.csv is checked against the manifest only.
export function checkBundle(directory: string): BundleCheck {
	const problems: string[] = [];
	const parse = <T>(name: string, text: string): T | undefined => {
		try {
			return JSON.parse(text) as T;
		} catch {
			problems.push(phrase('checkNotJson', { name }));
			return undefined;
		}
	};
	const failed = (): BundleCheck => ({ ok: false, files: 0, logEntries: 0, stampedThrough: null, problems });
	const onDisk: string[] = [];
	const walk = (folder: string): void => {
		for (const entry of readdirSync(path.join(directory, folder), { withFileTypes: true })) {
			const relative = folder ? `${folder}/${entry.name}` : entry.name;
			const kind = entry.isDirectory() || entry.isFile() ? entry : lstatSync(path.join(directory, relative));
			if (kind.isDirectory()) walk(relative);
			else if (!kind.isFile()) problems.push(phrase('checkNotFile', { relative }));
			else if (!LITTER.test(relative)) onDisk.push(relative);
		}
	};
	walk('');
	if (problems.length) return failed();
	const manifestFile = path.join(directory, 'manifest.json');
	if (!existsSync(manifestFile)) return problems.push(phrase('checkNoManifest')), failed();
	const manifest = parse<{ files?: Record<string, string>; log?: { entries?: number; head?: string | null } }>(
		'manifest.json',
		readFileSync(manifestFile, 'utf8')
	);
	if (!manifest?.files) return problems.push(phrase('checkEmptyManifest')), failed();

	for (const [relative, expected] of Object.entries(manifest.files)) {
		const file = path.join(directory, relative);
		if (path.relative(directory, file).startsWith('..')) problems.push(phrase('checkOutside', { relative }));
		else if (!existsSync(file)) problems.push(phrase('checkMissing', { relative }));
		else if (sha256(readFileSync(file)) !== expected) problems.push(phrase('checkChanged', { relative }));
	}
	for (const relative of onDisk)
		if (relative !== 'manifest.json' && !(relative in manifest.files)) problems.push(phrase('checkUnlisted', { relative }));

	const logFile = path.join(directory, 'case-log.jsonl');
	const entries: Record<string, unknown>[] = [];
	for (const [index, line] of (existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n').filter(Boolean) : []).entries()) {
		const entry = parse<Record<string, unknown>>(phrase('checkEntry', { index: index + 1 }), line);
		if (!entry) break;
		entries.push(entry);
	}
	const chain = checkChain(entries);
	if (!chain.ok) problems.push(phrase('checkChain', { brokenAt: chain.brokenAt }));
	if (manifest.log?.entries !== entries.length || (manifest.log?.head ?? null) !== (entries.at(-1)?.hash ?? null))
		problems.push(phrase('checkLogEnd'));

	const logged = new Map(entries.filter((entry) => entry.kind === 'capture').map((entry) => [String(entry.file), entry]));
	for (const relative of onDisk.filter((name) => name.startsWith('captures/') && !name.endsWith('.json'))) {
		const expected = logged.get(relative.slice('captures/'.length));
		if (!expected) {
			problems.push(phrase('checkNotLogged', { relative }));
			continue;
		}
		if (sha256(readFileSync(path.join(directory, relative))) !== expected.sha256)
			problems.push(phrase('checkHash', { relative }));
		const name = `${relative}.json`;
		if (!existsSync(path.join(directory, name))) {
			if (!(name in manifest.files)) problems.push(phrase('checkMissing', { relative: name }));
			continue;
		}
		const record = parse<Record<string, unknown> | null>(name, readFileSync(path.join(directory, name), 'utf8'));
		if (record !== undefined && ['sha256', 'url', 'route'].some((field) => record?.[field] !== expected[field]))
			problems.push(phrase('checkRecord', { name }));
	}

	let stampedThrough: number | null = null;
	const tokens = new Set<string>();
	for (const entry of entries.filter((item) => item.kind === 'timestamp')) {
		const token = path.basename(String(entry.token));
		const target = entries[Number(entry.entry) - 1];
		const file = path.join(directory, 'timestamps', token);
		tokens.add(token);
		if (!target || sha256(String(target.hash)) !== entry.digest)
			problems.push(phrase('checkDigest', { seq: String(entry.seq), entry: String(entry.entry) }));
		else if (!existsSync(file)) problems.push(phrase('checkTokenMissing', { token }));
		else if (!readFileSync(file).includes(Buffer.from(String(entry.digest), 'hex')))
			problems.push(phrase('checkTokenEntry', { token, entry: String(entry.entry) }));
		else stampedThrough = Math.max(stampedThrough ?? 0, Number(entry.entry));
	}
	for (const relative of onDisk.filter((name) => name.startsWith('timestamps/')))
		if (!tokens.has(relative.slice('timestamps/'.length))) problems.push(phrase('checkNotLogged', { relative }));

	return { ok: problems.length === 0, files: Object.keys(manifest.files).length, logEntries: entries.length, stampedThrough, problems };
}
