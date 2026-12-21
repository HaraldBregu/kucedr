// Lint as a gate: any error fails, and so does any rule with more warnings than warnings.json records for it, so the
// warnings that exist today are listed, grouped by what they can break, and no new one gets in. A rule that is not
// recorded may have none. Exits 2 when ESLint itself could not run.
//   node scripts/warnings.mjs [--from <eslint -f json output>] [--recorded <file>]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const from = args.includes('--from') ? args[args.indexOf('--from') + 1] : undefined;
const { groups } = JSON.parse(
	readFileSync(
		args.includes('--recorded')
			? args[args.indexOf('--recorded') + 1]
			: fileURLToPath(new URL('warnings.json', import.meta.url)),
		'utf8'
	)
);

let results;
try {
	results = JSON.parse(
		from
			? readFileSync(from, 'utf8')
			: spawnSync(process.execPath, ['node_modules/eslint/bin/eslint.js', '.', '-f', 'json'], {
					encoding: 'utf8',
					maxBuffer: 512 * 1024 * 1024,
				}).stdout
	);
} catch {
	console.error('Lint could not run: ESLint gave no readable result. Run `npm run lint` to see why.');
	process.exit(2);
}

const found = new Map();
const errors = [];
for (const { filePath, messages } of results)
	for (const message of messages) {
		if (message.severity === 2) errors.push(`${filePath}:${message.line} ${message.ruleId ?? ''} ${message.message}`);
		else found.set(message.ruleId, (found.get(message.ruleId) ?? 0) + 1);
	}

const recorded = new Map(Object.values(groups).flatMap((rules) => Object.entries(rules)));
let failed = errors.length > 0;
for (const error of errors) console.error(`error ${error}`);
for (const [group, rules] of Object.entries({
	...groups,
	'not recorded': Object.fromEntries([...found.keys()].filter((rule) => !recorded.has(rule)).map((rule) => [rule, 0])),
})) {
	if (Object.keys(rules).length === 0) continue;
	console.log(`${group}:`);
	for (const [rule, limit] of Object.entries(rules)) {
		const count = found.get(rule) ?? 0;
		if (count > limit) failed = true;
		console.log(
			`  ${rule}: ${count} warning(s), ${limit} recorded${count > limit ? ' — new warnings, fix them' : count < limit ? ' — lower the number in scripts/warnings.json' : ''}`
		);
	}
}
if (failed) process.exit(1);
