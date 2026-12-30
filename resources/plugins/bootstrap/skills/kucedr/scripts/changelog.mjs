#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { commits } from './lib/commits.mjs';
import { options } from './lib/options.mjs';
import { sections } from './lib/sections.mjs';

const USAGE = `Usage: node changelog.mjs [folder] [--from <ref>] [--to <ref>] [--version <x.y.z>] [--write]

A changelog section drafted from git commits, in the Keep a Changelog shape. Prints it; the
repository is only read unless --write is given.

  folder             the git repository (default: the current folder)
  --from <ref>       the commits after this tag or commit (default: the latest tag)
  --to <ref>         up to this ref (default: HEAD)
  --version <x.y.z>  head the section "[x.y.z] - <today>" instead of "[Unreleased]"
  --write            also insert the section into CHANGELOG.md, above the latest release;
                     needs --version, and creates the file when there is none

Output: a "## [...]" heading and the commit subjects under Added, Changed, Fixed, Removed and
Security, each with its short hash. A subject is sorted by its first word ("Add", "Fix",
"Remove") or its conventional prefix ("feat:", "fix:"); edit the draft before publishing it.

Example: node changelog.mjs . --from v1.2.3 --version 1.3.0`;

const { values, positionals } = options(USAGE, {
	from: { type: 'string' },
	to: { type: 'string' },
	version: { type: 'string' },
	write: { type: 'boolean' },
});
const root = path.resolve(positionals[0] ?? '.');
if (values.write && !values.version) {
	console.error('--write needs --version: an Unreleased section is edited by hand.');
	process.exit(2);
}
const { items } = commits(root, values.from, values.to);
const heading = values.version ? `## [${values.version}] - ${new Date().toISOString().slice(0, 10)}` : '## [Unreleased]';
const body = sections(items)
	.map(([name, entries]) => `### ${name}\n\n${entries.map((entry) => `- ${entry.subject} (${entry.hash})`).join('\n')}`)
	.join('\n\n');
const section = `${heading}\n\n${body || 'No changes.'}\n`;
console.log(section);

if (values.write) {
	const file = path.join(root, 'CHANGELOG.md');
	const current = existsSync(file) ? readFileSync(file, 'utf8') : '# Changelog\n\n';
	const release = current.search(/^## (?!\[?Unreleased\b)(?:\[|.*\d)/im);
	writeFileSync(file, release < 0 ? `${current.trimEnd()}\n\n${section}` : `${current.slice(0, release)}${section}\n${current.slice(release)}`);
	console.error(`Inserted into ${file}`);
}
