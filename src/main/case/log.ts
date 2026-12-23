import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, truncateSync } from 'node:fs';
import path from 'node:path';
import { sealLine } from '../vault/seal_line';
import { unsealLine } from '../vault/unseal_line';
import { workspaceScope } from '../workspaces/scope';
import type { Workspace } from '../workspaces/types';
import { phrase } from '../phrase';

export interface CaseEntry {
	readonly seq: number;
	readonly time: string;
	readonly kind: string;
	readonly prev: string;
	readonly hash: string;
	readonly [field: string]: unknown;
}

const GENESIS = '0'.repeat(64);
const heads = new Map<string, { seq: number; hash: string; size?: number }>();

export const caseLogFile = (workspace: Workspace): string | undefined =>
	workspace.case ? path.join(workspace.case, 'log.jsonl') : undefined;

// The hash of an entry is the SHA-256 of its JSON without the hash, in the order it was written.
export function entryHash(entry: Record<string, unknown>): string {
	const { hash: _, ...body } = entry;
	return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

export function readCaseLog(workspace: Workspace): CaseEntry[] {
	const file = caseLogFile(workspace);
	if (!file || !existsSync(file)) return [];
	const content = readFileSync(file, 'utf8');
	return content
		.slice(0, content.lastIndexOf('\n') + 1)
		.split('\n')
		.filter(Boolean)
		.map((line) => JSON.parse(unsealLine(line)) as CaseEntry);
}

// Each entry carries the hash of the one before, so an entry removed or edited breaks the chain.
export function checkChain(entries: readonly Record<string, unknown>[]): { ok: boolean; brokenAt?: number } {
	let prev = GENESIS;
	for (const [index, entry] of entries.entries()) {
		if (entry.prev !== prev || entry.seq !== index + 1 || entry.hash !== entryHash(entry)) return { ok: false, brokenAt: index + 1 };
		prev = String(entry.hash);
	}
	return { ok: true };
}

// Appends to the case log of the workspace in scope, if it is a sealed case. The log is append-only
// and sealed line by line when the vault is on, like a chat's run record.
export function logCase(kind: string, fields: Record<string, unknown>, workspace = workspaceScope.getStore()): void {
	const file = workspace && caseLogFile(workspace);
	if (!file) return;
	const size = (): number | undefined => statSync(file, { throwIfNoEntry: false })?.size;
	try {
		let head = heads.get(file);
		if (!head || head.size !== size()) {
			if (existsSync(file)) {
				const content = readFileSync(file);
				const end = content.lastIndexOf(0x0a) + 1;
				if (end < content.length) truncateSync(file, end);
			}
			const last = readCaseLog(workspace).at(-1);
			head = last ? { seq: last.seq, hash: last.hash } : { seq: 0, hash: GENESIS };
		}
		const body = { seq: head.seq + 1, time: new Date().toISOString(), kind, ...fields, prev: head.hash };
		const hash = entryHash(body);
		mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		appendFileSync(file, `${sealLine(JSON.stringify({ ...body, hash }))}\n`, { mode: 0o600 });
		heads.set(file, { seq: body.seq, hash, size: size() });
	} catch (error) {
		throw new Error(phrase('caseLogFailed', { value: error instanceof Error ? error.message : String(error) }), {
			cause: error,
		});
	}
}
