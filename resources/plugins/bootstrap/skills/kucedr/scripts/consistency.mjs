#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { options } from './lib/options.mjs';
import { walk } from './lib/walk.mjs';

const USAGE = `Usage: node consistency.mjs [folder] [--docs <subfolder>] [--json]

Claims in a project's Markdown that no longer match the tree. Reads only.

  folder             the project folder (default: the current folder)
  --docs <subfolder> check only the Markdown under this subfolder (default: all of it)
  --json             print the report as JSON

Two kinds of claim are checked. A path in backticks, such as \`src/main/index.ts\` or
\`docs/SETUP.md:12\`, must exist; only a path that starts with one of the project's own
top-level folders counts, so a MIME type or a URL part is not mistaken for one. An
"npm run <script>" must name a script of the root package.json. Placeholders (<name>, *, {a,b})
and CHANGELOG.md, which describes the past, are skipped.

Output: one line per stale claim as file:line, the claim and what is wrong, then the totals.

Example: node consistency.mjs . --docs docs`;

const { values, positionals } = options(USAGE, { docs: { type: 'string' }, json: { type: 'boolean' } });
const root = path.resolve(positionals[0] ?? '.');
const manifest = path.join(root, 'package.json');
const scripts = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {}) : undefined;
const folders = new Set(
	readdirSync(root, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
);
const PATH = /^(?:\.\/)?([\w@.-]+(?:\/[\w@.()[\]-]+)+)\/?(?::\d+(?:-\d+)?)?$/;

const documents = [...walk(root)]
	.map((file) => file.path)
	.filter((file) => file.toLowerCase().endsWith('.md') && path.basename(file) !== 'CHANGELOG.md')
	.filter((file) => !values.docs || !path.relative(values.docs, file).startsWith('..'));
const stale = [];
for (const document of documents) {
	const lines = readFileSync(path.join(root, document), 'utf8').split('\n');
	lines.forEach((text, index) => {
		const claim = (value, problem) => stale.push({ file: document, line: index + 1, claim: value, problem });
		for (const [, span] of text.matchAll(/`([^`\s]+)`/g)) {
			const target = span.match(PATH)?.[1];
			if (!target || !folders.has(target.split('/')[0])) continue;
			if (!existsSync(path.join(root, target)) && !existsSync(path.join(root, path.dirname(document), target)))
				claim(span, 'no such path');
		}
		if (!scripts || /--workspaces?\b|--prefix\b|\s-w\s|\brun -C\s/.test(text)) return;
		for (const [, name] of text.matchAll(/\bnpm run (?:-[\w=-]+ )*(?!-)([\w:.-]*\w)/g))
			if (!scripts[name]) claim(`npm run ${name}`, 'no such script in package.json');
	});
}
const report = {
	folder: root,
	documents: documents.length,
	staleDocuments: new Set(stale.map((item) => item.file)).size,
	stale,
};

if (values.json) console.log(JSON.stringify(report, null, 2));
else {
	for (const item of stale) console.log(`${item.file}:${item.line}  ${item.claim}  (${item.problem})`);
	console.log(`${stale.length} stale claims in ${report.staleDocuments} of ${report.documents} documents`);
}
