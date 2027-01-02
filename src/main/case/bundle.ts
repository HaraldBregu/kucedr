import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { Workspace } from '../workspaces/types';
import { listCaptures } from './captures';
import { readCaseLog } from './log';
import { readCapture } from './read';
import { phrase } from '../phrase';

const csv = (value: unknown): string => {
	const text = String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&");
	return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const NOTE = `# How this bundle was made

This folder was exported by Kucedr. It records what was captured and how; it does not say that
anything is admissible or that a capture is complete.

- captures/ holds each capture as it was saved, with a record beside it (\`<file>.json\`): the
  address, title, UTC time, the connection used (direct, private, proxy or Tor, with the proxy
  host), who asked for it, and the SHA-256 of the file's bytes taken when it was saved.
- evidence.csv lists the same records in one table. A value that a spreadsheet would run as a formula
  has an apostrophe in front.
- case-log.jsonl is the case's log: one JSON object per line, each with the SHA-256 of the entry
  before it (prev) and its own (hash, the SHA-256 of the entry's JSON without the hash field), so an
  entry that was removed or edited breaks the chain. case-log.txt is the same log to read.
- timestamps/ holds the tokens of any trusted timestamp service the case used (RFC 3161). Each
  signs the SHA-256 of one log entry's hash (the entry number is in its name, and the log records
  the service and the digest). To check one with OpenSSL:
  \`openssl ts -verify -digest <digest from the log> -in timestamps/<token>.tsr -CAfile <the service's CA>\`.
- manifest.json lists the SHA-256 of every file here.

To check it: in Kucedr, Settings → Workspaces → Check a bundle. It recomputes every file's hash,
compares each capture and its record with what the log recorded for it, checks the log's chain and
where it ends, and says which entries a timestamp token names. It does not check who signed a token:
the OpenSSL command above does, and then a token for entry N fixes entries 1 to N in time. When a
hosted model was used, page text the assistant read was sent to that provider; the log names each
tool call, except what a bot did on a coding agent or in a terminal.
`;

// Writes the case's evidence bundle into a new folder inside `destination` and returns its path.
export function exportBundle(workspace: Workspace, name: string, destination: string): string {
	const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
	const directory = path.join(destination, `${name.replace(/[<>:"/\\|?*]/g, '-')} evidence ${stamp}`);
	if (existsSync(directory)) throw new Error(phrase('bundleExists'));
	mkdirSync(path.join(directory, 'captures'), { recursive: true });
	const captures = listCaptures(workspace);
	for (const capture of captures)
		for (const file of [capture.file, `${capture.file}.json`])
			writeFileSync(
				path.join(directory, 'captures', file),
				readCapture(path.join(workspace.library, file))
			);
	writeFileSync(
		path.join(directory, 'evidence.csv'),
		[
			'id,file,kind,url,title,time,route,proxy,by,chat,sha256',
			...captures.map((c) =>
				[c.id, c.file, c.kind, c.url, c.title, c.time, c.route, c.proxy, c.by, c.chat, c.sha256].map(csv).join(',')
			),
		].join('\n') + '\n'
	);
	const stamps = workspace.case ? path.join(workspace.case, 'timestamps') : '';
	if (stamps && existsSync(stamps)) {
		mkdirSync(path.join(directory, 'timestamps'));
		for (const token of readdirSync(stamps)) copyFileSync(path.join(stamps, token), path.join(directory, 'timestamps', token));
	}
	const log = readCaseLog(workspace);
	writeFileSync(path.join(directory, 'case-log.jsonl'), log.map((entry) => JSON.stringify(entry)).join('\n') + (log.length ? '\n' : ''));
	writeFileSync(
		path.join(directory, 'case-log.txt'),
		log
			.map(({ seq, time, kind, prev: _, hash, ...rest }) => `${seq}. ${time} ${kind} ${JSON.stringify(rest)}\n   ${hash}`)
			.join('\n') + '\n'
	);
	writeFileSync(path.join(directory, 'integrity.md'), NOTE);
	const files: Record<string, string> = {};
	const walk = (folder: string): void => {
		for (const entry of readdirSync(path.join(directory, folder), { withFileTypes: true })) {
			const relative = folder ? `${folder}/${entry.name}` : entry.name;
			if (entry.isDirectory()) walk(relative);
			else files[relative] = createHash('sha256').update(readFileSync(path.join(directory, relative))).digest('hex');
		}
	};
	walk('');
	writeFileSync(
		path.join(directory, 'manifest.json'),
		`${JSON.stringify({ created: new Date().toISOString(), app: `Kucedr ${app.getVersion()}`, case: name, hash: 'sha256', log: { entries: log.length, head: log.at(-1)?.hash ?? null }, files }, null, 2)}\n`
	);
	return directory;
}
