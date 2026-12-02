import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface VerifyResult {
	readonly ok: boolean;
	readonly files: number;
	readonly logEntries: number;
	readonly stampedThrough: number | null;
	readonly problems: readonly string[];
}

const sha256 = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');
const LITTER = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\._[^/]*)$/;

// Checks every file against the manifest, each capture against the hash the chained case log
// recorded for it, the log's chain and its end, and each timestamp token against the entry it
// signs. Nothing is trusted from the bundle that the log does not also record. The app runs the
// same check (src/main/case/check.ts).
export function verifyBundle(directory: string): VerifyResult {
	const problems: string[] = [];
	const parse = <T>(name: string, text: string): T | undefined => {
		try {
			return JSON.parse(text) as T;
		} catch {
			problems.push(`${name}: not valid JSON.`);
			return undefined;
		}
	};
	const failed = (): VerifyResult => ({ ok: false, files: 0, logEntries: 0, stampedThrough: null, problems });
	const manifestFile = path.join(directory, 'manifest.json');
	if (!existsSync(manifestFile)) return problems.push('manifest.json is missing.'), failed();
	const manifest = parse<{ files?: Record<string, string>; log?: { entries?: number; head?: string | null } }>(
		'manifest.json',
		readFileSync(manifestFile, 'utf8')
	);
	if (!manifest?.files) return problems.push('manifest.json lists no files.'), failed();

	const onDisk: string[] = [];
	const walk = (folder: string): void => {
		for (const entry of readdirSync(path.join(directory, folder), { withFileTypes: true })) {
			const relative = folder ? `${folder}/${entry.name}` : entry.name;
			if (entry.isDirectory()) walk(relative);
			else if (!LITTER.test(relative)) onDisk.push(relative);
		}
	};
	walk('');
	for (const [relative, expected] of Object.entries(manifest.files)) {
		const file = path.join(directory, relative);
		if (path.relative(directory, file).startsWith('..')) problems.push(`${relative}: outside the bundle.`);
		else if (!existsSync(file)) problems.push(`${relative}: missing.`);
		else if (sha256(readFileSync(file)) !== expected) problems.push(`${relative}: changed since the bundle was made.`);
	}
	for (const relative of onDisk)
		if (relative !== 'manifest.json' && !(relative in manifest.files)) problems.push(`${relative}: not listed in manifest.json.`);

	const logFile = path.join(directory, 'case-log.jsonl');
	const entries: Record<string, unknown>[] = [];
	for (const [index, line] of (existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n').filter(Boolean) : []).entries()) {
		const entry = parse<Record<string, unknown>>(`case-log.jsonl entry ${index + 1}`, line);
		if (!entry) break;
		entries.push(entry);
	}
	let prev = '0'.repeat(64);
	for (const [index, entry] of entries.entries()) {
		const { hash, ...body } = entry;
		if (entry.prev !== prev || entry.seq !== index + 1 || hash !== sha256(JSON.stringify(body))) {
			problems.push(`case-log.jsonl: the chain breaks at entry ${index + 1}.`);
			break;
		}
		prev = String(hash);
	}
	if (manifest.log?.entries !== entries.length || (manifest.log?.head ?? null) !== (entries.at(-1)?.hash ?? null))
		problems.push('case-log.jsonl: does not end where manifest.json says the log ends.');

	const logged = new Map(entries.filter((entry) => entry.kind === 'capture').map((entry) => [String(entry.file), String(entry.sha256)]));
	for (const relative of onDisk.filter((name) => name.startsWith('captures/') && !name.endsWith('.json'))) {
		const expected = logged.get(relative.slice('captures/'.length));
		if (!expected) problems.push(`${relative}: not in the case log.`);
		else if (sha256(readFileSync(path.join(directory, relative))) !== expected)
			problems.push(`${relative}: does not match the hash the case log recorded when it was captured.`);
	}

	let stampedThrough: number | null = null;
	const tokens = new Set<string>();
	for (const entry of entries.filter((item) => item.kind === 'timestamp')) {
		const token = path.basename(String(entry.token));
		const target = entries[Number(entry.entry) - 1];
		const file = path.join(directory, 'timestamps', token);
		tokens.add(token);
		if (!target || sha256(String(target.hash)) !== entry.digest)
			problems.push(`case-log.jsonl entry ${String(entry.seq)}: its timestamp digest does not match entry ${String(entry.entry)}.`);
		else if (!existsSync(file)) problems.push(`timestamps/${token}: missing.`);
		else if (!readFileSync(file).includes(Buffer.from(String(entry.digest), 'hex')))
			problems.push(`timestamps/${token}: does not sign entry ${String(entry.entry)}.`);
		else stampedThrough = Math.max(stampedThrough ?? 0, Number(entry.entry));
	}
	for (const relative of onDisk.filter((name) => name.startsWith('timestamps/')))
		if (!tokens.has(relative.slice('timestamps/'.length))) problems.push(`${relative}: not in the case log.`);

	return { ok: problems.length === 0, files: Object.keys(manifest.files).length, logEntries: entries.length, stampedThrough, problems };
}
