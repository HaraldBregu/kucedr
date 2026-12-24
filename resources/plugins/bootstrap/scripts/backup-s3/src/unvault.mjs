import { createDecipheriv } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import { Readable } from 'node:stream';
import { head } from './head.mjs';
import { LINE, VAULT } from './magic.mjs';

function open(raw, key) {
	const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(8, 20));
	decipher.setAuthTag(raw.subarray(20, 36));
	return Buffer.concat([decipher.update(raw.subarray(36)), decipher.final()]);
}

async function* openLines(source, key) {
	const plain = (line) => {
		const raw = line.startsWith('v1:') ? Buffer.from(line.slice(LINE.length), 'base64') : undefined;
		if (!raw?.subarray(0, VAULT.length).equals(VAULT)) return line;
		try {
			return open(raw, key).toString('latin1');
		} catch {
			return line;
		}
	};
	let rest = '';
	for await (const chunk of createReadStream(source, { encoding: 'latin1' })) {
		const [end, ...lines] = chunk.split('\n');
		rest += end;
		if (!lines.length) continue;
		const last = lines.pop();
		yield Buffer.from(`${[rest, ...lines].map(plain).join('\n')}\n`, 'latin1');
		rest = last;
	}
	yield Buffer.from(plain(rest), 'latin1');
}

// Files sealed whole, and append-only files sealed line by line, are opened with the vault key.
export async function unvault(source, vaultKey) {
	if (!vaultKey) return createReadStream(source);
	const start = await head(source, VAULT.length);
	const key = Buffer.from(vaultKey, 'base64');
	if (start.equals(VAULT)) return Readable.from([open(await fs.readFile(source), key)]);
	if (!start.subarray(0, LINE.length).equals(LINE) && !source.endsWith('.jsonl')) return createReadStream(source);
	return Readable.from(openLines(source, key));
}
