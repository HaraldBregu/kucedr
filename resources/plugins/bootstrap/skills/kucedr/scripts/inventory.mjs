#!/usr/bin/env node
import path from 'node:path';
import { options } from './lib/options.mjs';
import { size } from './lib/size.mjs';
import { walk } from './lib/walk.mjs';

const USAGE = `Usage: node inventory.mjs [folder] [--stale <days>] [--top <n>] [--json]

What is in a folder, how big it is and how stale. Reads only.

  folder          the folder to inspect (default: the current folder)
  --stale <days>  a file untouched for this many days counts as stale (default: 180)
  --top <n>       how many areas, file types and largest files to list (default: 10)
  --json          print the report as JSON

Output: the totals, then the top-level areas (files, size, last change, stale share), the
commonest file types and the largest files. Dependency and build folders (.git, node_modules,
dist, out, build, coverage) are not counted.

Example: node inventory.mjs ~/projects/shop --stale 90`;

const { values, positionals } = options(USAGE, {
	stale: { type: 'string', default: '180' },
	top: { type: 'string', default: '10' },
	json: { type: 'boolean' },
});
const root = path.resolve(positionals[0] ?? '.');
const cutoff = Date.now() - Number(values.stale) * 86_400_000;
const top = Number(values.top);
const day = (time) => (time ? new Date(time).toISOString().slice(0, 10) : '-');
const count = (map, key, file) => {
	const entry = map.get(key) ?? { name: key, files: 0, bytes: 0, changed: 0, stale: 0 };
	entry.files += 1;
	entry.bytes += file.size;
	entry.changed = Math.max(entry.changed, file.mtimeMs);
	if (file.mtimeMs < cutoff) entry.stale += 1;
	map.set(key, entry);
};

const areas = new Map();
const types = new Map();
const files = [];
for (const file of walk(root)) {
	files.push(file);
	count(areas, file.path.includes(path.sep) ? `${file.path.split(path.sep)[0]}/` : '.', file);
	count(types, path.extname(file.path).toLowerCase() || '(none)', file);
}
const largest = (entries) => [...entries].sort((a, b) => b.bytes - a.bytes).slice(0, top);
const report = {
	folder: root,
	files: files.length,
	bytes: files.reduce((total, file) => total + file.size, 0),
	lastChange: day(files.reduce((latest, file) => Math.max(latest, file.mtimeMs), 0)),
	staleDays: Number(values.stale),
	staleFiles: files.filter((file) => file.mtimeMs < cutoff).length,
	areas: largest(areas.values()).map((area) => ({ ...area, changed: day(area.changed) })),
	types: largest(types.values()).map(({ name, files: number, bytes }) => ({ type: name, files: number, bytes })),
	largest: [...files].sort((a, b) => b.size - a.size).slice(0, top).map((file) => ({ path: file.path, bytes: file.size })),
};

if (values.json) console.log(JSON.stringify(report, null, 2));
else {
	console.log(
		`${report.folder}: ${report.files} files, ${size(report.bytes)}, last change ${report.lastChange}, ` +
			`${report.staleFiles} untouched for ${report.staleDays}+ days`
	);
	console.log('\nAreas (files, size, last change, stale)');
	for (const area of report.areas)
		console.log(
			`  ${area.name.padEnd(28)} ${String(area.files).padStart(7)}  ${size(area.bytes).padStart(9)}  ${area.changed}  ` +
				`${Math.round((area.stale / area.files) * 100)}%`
		);
	console.log('\nFile types (files, size)');
	for (const type of report.types) console.log(`  ${type.type.padEnd(28)} ${String(type.files).padStart(7)}  ${size(type.bytes).padStart(9)}`);
	console.log('\nLargest files');
	for (const file of report.largest) console.log(`  ${size(file.bytes).padStart(9)}  ${file.path}`);
}
