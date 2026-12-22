import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Workspace } from '../workspaces/types';
import { logCase, readCaseLog } from './log';

// DER, just enough for an RFC 3161 TimeStampReq: no dependency is needed for a fixed structure.
function tlv(tag: number, body: Buffer): Buffer {
	const long: number[] = [];
	if (body.length > 0x7f) for (let rest = body.length; rest > 0; rest >>= 8) long.unshift(rest & 0xff);
	const length = long.length ? Buffer.from([0x80 | long.length, ...long]) : Buffer.from([body.length]);
	return Buffer.concat([Buffer.from([tag]), length, body]);
}

const SHA256 = tlv(0x30, Buffer.concat([tlv(0x06, Buffer.from('608648016503040201', 'hex')), Buffer.from([0x05, 0x00])]));

export function timestampRequest(digest: Buffer, nonce: Buffer): Buffer {
	return tlv(
		0x30,
		Buffer.concat([
			tlv(0x02, Buffer.from([1])),
			tlv(0x30, Buffer.concat([SHA256, tlv(0x04, digest)])),
			tlv(0x02, nonce),
			Buffer.from([0x01, 0x01, 0xff]),
		])
	);
}

// The PKIStatus at the start of a TimeStampResp: 0 granted, 1 granted with modifications.
function status(response: Buffer): number {
	let at = 0;
	const skipHeader = (): void => {
		at += 1;
		const first = response[at++];
		if (first & 0x80) at += first & 0x7f;
	};
	skipHeader(); // TimeStampResp SEQUENCE
	skipHeader(); // PKIStatusInfo SEQUENCE
	if (response[at] !== 0x02) return -1;
	return response[at + 2];
}

const settingsFile = (workspace: Workspace): string => path.join(workspace.case ?? '', 'timestamp.json');

export function timestampService(workspace: Workspace): string {
	try {
		return (JSON.parse(readFileSync(settingsFile(workspace), 'utf8')) as { url?: string }).url ?? '';
	} catch {
		return '';
	}
}

export function setTimestampService(workspace: Workspace, url: string): void {
	if (!workspace.case) throw new Error('Only a sealed case keeps a timestamp service.');
	if (url && !/^https?:\/\//i.test(url)) throw new Error('Enter the service address, starting with https://.');
	mkdirSync(workspace.case, { recursive: true, mode: 0o700 });
	writeFileSync(settingsFile(workspace), JSON.stringify({ url }), { mode: 0o600 });
}

// Asks the case's chosen timestamp service to sign the SHA-256 of the log's last entry, which fixes
// the whole chain up to it in time. The token is kept in the case and the request is logged.
export async function timestampLog(workspace: Workspace): Promise<{ file: string; digest: string }> {
	const url = timestampService(workspace);
	if (!workspace.case || !url) throw new Error('Choose a timestamp service for this case first.');
	const head = readCaseLog(workspace).at(-1);
	if (!head) throw new Error('The case log is empty, so there is nothing to timestamp yet.');
	const digest = createHash('sha256').update(head.hash).digest();
	const nonce = randomBytes(8);
	nonce[0] = (nonce[0] & 0x7f) || 1;
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/timestamp-query' },
		body: new Uint8Array(timestampRequest(digest, nonce)),
		signal: AbortSignal.timeout(30_000),
	});
	if (!response.ok) throw new Error(`The timestamp service answered ${response.status}.`);
	const token = Buffer.from(await response.arrayBuffer());
	const granted = status(token);
	if (granted !== 0 && granted !== 1) throw new Error('The timestamp service did not grant the request.');
	if (!token.includes(digest) || !token.includes(nonce))
		throw new Error('The timestamp service answered with a token for another request, so nothing was saved.');
	const directory = path.join(workspace.case, 'timestamps');
	mkdirSync(directory, { recursive: true, mode: 0o700 });
	const file = path.join(directory, `log-${head.seq}-${Date.now()}.tsr`);
	if (existsSync(file)) throw new Error('A timestamp with that name is already there.');
	writeFileSync(file, token, { mode: 0o600 });
	logCase('timestamp', { service: url, entry: head.seq, digest: digest.toString('hex'), token: path.basename(file) }, workspace);
	return { file, digest: digest.toString('hex') };
}
