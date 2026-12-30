#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { options } from './lib/options.mjs';

const USAGE = `Usage: node planning.mjs [folder] [--stale <days>] [--write]

Upkeep of a planning folder: which items of its todo.md are finished and belong under "Done",
which are stale, and which have no detail entry. Reads only unless --write is given.

  folder          the planning folder, with a todo.md (default: ./planning, else the current folder)
  --stale <days>  an item in progress or blocked is stale once todo.md has not changed for this
                  many days (default: 30)
  --write         move the finished items, with their sub-items and notes, under "## Done" in
                  todo.md

An item is a top-level line "- [ ] **F-002** Text. \`open\`": a checkbox, an id in bold and a
status in backticks (open, in progress, blocked, done). It is finished when it is checked, when
its status is done, or when it has sub-items and all of them are checked. Its detail entry is a
heading that starts with the id ("### F-002 ...") in another Markdown file of the folder.

Output: the counts by status, then the finished items to move, the stale items and the items
without a detail entry.

Example: node planning.mjs ~/work/planning --stale 14`;

const ITEM = /^- \[([ xX])\] \*\*([A-Z]+-\d+)\*\*(.*?)(?:`([Oo]pen|[Ii]n progress|[Bb]locked|[Dd]one)`)?\s*$/;
const STEP = /^\s+(?:[-*+]|\d+[.)])\s+\[([ xX])\]/;
const BLOCK = /^\s*(?:#{1,6}\s|>|<|```|~~~|[-*+]\s|\d+[.)]\s|([-*_])(?:\s*\1){2})/;

const { values, positionals } = options(USAGE, { stale: { type: 'string', default: '30' }, write: { type: 'boolean' } });
const root = path.resolve(positionals[0] ?? (existsSync('planning/todo.md') ? 'planning' : '.'));
const file = path.join(root, 'todo.md');
if (!existsSync(file)) {
	console.error(`No todo.md in ${root}.`);
	process.exit(2);
}
const lines = readFileSync(file, 'utf8').split('\n');
const done = lines.findIndex((line) => /^## Done\s*$/i.test(line));
const items = [];
let item;
lines.forEach((line, index) => {
	const match = line.match(ITEM);
	if (match) {
		const [, box, id, text, status] = match;
		item = { id, text: text.trim(), status: status ?? 'open', checked: box !== ' ', start: index, end: index + 1, steps: [], filed: done >= 0 && index > done };
		items.push(item);
	} else if (item && line.trim()) {
		const follows = item.end === index && !BLOCK.test(line);
		if (follows || /^\s/.test(line)) {
			const step = line.match(STEP);
			if (step) item.steps.push(step[1] !== ' ');
			item.end = index + 1;
		} else item = undefined;
	}
});
const finished = (item) => item.checked || item.status === 'done' || (item.steps.length > 0 && item.steps.every(Boolean));
const toMove = items.filter((item) => finished(item) && !item.filed);
const idleDays = Math.floor((Date.now() - statSync(file).mtimeMs) / 86_400_000);
const stale = idleDays >= Number(values.stale) ? items.filter((item) => !finished(item) && item.status !== 'open') : [];
const detail = readdirSync(root)
	.filter((name) => name.endsWith('.md') && name !== 'todo.md')
	.map((name) => readFileSync(path.join(root, name), 'utf8'))
	.join('\n');
const missing = items.filter((item) => !new RegExp(`^#+ ${item.id}\\b`, 'm').test(detail));

const counts = {};
for (const item of items) counts[finished(item) ? 'done' : item.status] = (counts[finished(item) ? 'done' : item.status] ?? 0) + 1;
console.log(`${file}: ${items.length} items (${Object.entries(counts).map(([status, count]) => `${count} ${status}`).join(', ')}), last changed ${idleDays} days ago`);
const show = (title, entries) => {
	console.log(`\n${title}: ${entries.length}`);
	for (const item of entries) console.log(`  ${item.id} ${item.text} (${item.status})`);
};
show(values.write ? 'Finished, moved under "## Done"' : 'Finished, to move under "## Done" (--write)', toMove);
show(`Stale, in progress or blocked with no change for ${values.stale}+ days`, stale);
show('Without a detail entry', missing);

if (values.write && toMove.length) {
	const moved = new Set(toMove.flatMap((item) => Array.from({ length: item.end - item.start }, (_, offset) => item.start + offset)));
	const block = toMove.flatMap((item) => {
		const [line, ...rest] = lines.slice(item.start, item.end);
		const first = line.replace(/^- \[ \]/, '- [x]');
		if (line.match(ITEM)[4]) return [first.replace(/`[^`]+`(\s*)$/, '`done`$1'), ...rest];
		const wrapped = rest[0]?.trim() && !BLOCK.test(rest[0]);
		return [wrapped ? first : first.replace(/\s*$/, ' `done`$&'), ...rest];
	});
	const kept = lines.filter((_, index) => !moved.has(index));
	const heading = kept.findIndex((line) => /^## Done\s*$/i.test(line));
	const next =
		heading < 0
			? [...kept.join('\n').trimEnd().split('\n'), '', '## Done', '', ...block, '']
			: [...kept.slice(0, heading + 1), '', ...block, ...kept.slice(heading + 1).join('\n').replace(/^\n+/, '\n').split('\n')];
	writeFileSync(file, next.join('\n'));
}
