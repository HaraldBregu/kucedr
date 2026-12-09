#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { commits } from './lib/commits.mjs';
import { git } from './lib/git.mjs';
import { options } from './lib/options.mjs';
import { sections } from './lib/sections.mjs';

const USAGE = `Usage: node notes.mjs [folder] [--from <ref>] [--to <ref>] [--version <x.y.z>] [--out <file>]

A release-notes draft from git commits, for a person to edit. Prints it; the repository is
only read unless --out is given.

  folder             the git repository (default: the current folder)
  --from <ref>       the commits after this tag or commit (default: the latest tag)
  --to <ref>         up to this ref (default: HEAD)
  --version <x.y.z>  the version in the title (default: the version in package.json)
  --out <file>       also save the draft to this file; a file that exists is never overwritten

Output: Markdown with a title, a line of facts (commits, contributors, files changed), what is
new, what was fixed, the other changes (the first 20) and the contributors.

Example: node notes.mjs . --from v1.2.3 --out release-notes.md`;

const TITLES = { Added: 'New', Fixed: 'Fixed', Changed: 'Changed', Removed: 'Removed', Security: 'Security' };

const { values, positionals } = options(USAGE, {
	from: { type: 'string' },
	to: { type: 'string' },
	version: { type: 'string' },
	out: { type: 'string' },
});
const root = path.resolve(positionals[0] ?? '.');
const manifest = path.join(root, 'package.json');
const project = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : {};
const { since, items } = commits(root, values.from, values.to);
const authors = [...new Set(items.map((item) => item.author))].sort();
const changed = since ? git(root, 'diff', '--shortstat', since, values.to ?? 'HEAD') : '';
const list = (entries) => [
	...entries.slice(0, 20).map((entry) => `- ${entry.subject}`),
	...(entries.length > 20 ? [`- and ${entries.length - 20} more`] : []),
];
const notes = [
	`# ${project.name ?? path.basename(root)} ${values.version ?? project.version ?? ''} release notes (draft)`.replace('  ', ' '),
	'',
	[
		new Date().toISOString().slice(0, 10),
		`${items.length} commits${since ? ` since ${since}` : ''}`,
		`${authors.length} contributor${authors.length === 1 ? '' : 's'}`,
		...(changed ? [changed] : []),
	].join(' · '),
	...sections(items).flatMap(([name, entries]) => ['', `## ${TITLES[name]}`, '', ...list(entries)]),
	'',
	'## Contributors',
	'',
	authors.join(', ') || 'None.',
	'',
].join('\n');
console.log(notes);

if (values.out) {
	writeFileSync(path.resolve(values.out), notes, { flag: 'wx' });
	console.error(`Saved to ${path.resolve(values.out)}`);
}
