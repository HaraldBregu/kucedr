#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { git } from './lib/git.mjs';
import { options } from './lib/options.mjs';

const USAGE = `Usage: node health.mjs [folder] [--run] [--timeout <seconds>] [--json]

Lint, types and tests of a Node project, and a short verdict. Without --run it only reports
which checks the project has and the state of its git tree; nothing is executed.

  folder               the project folder, with a package.json (default: the current folder)
  --run                run the checks: the project's own lint, typecheck and test scripts
  --timeout <seconds>  the longest one check may take with --run (default: 900)
  --json               print the report as JSON

Output: the branch and the number of uncommitted files, one line per check (the npm script it
maps to and, with --run, passed or failed, the time it took and the end of a failed check's
output), then the verdict: "not run", "healthy" or "failing". Exits 1 when a check fails.

Example: node health.mjs . --run --timeout 300`;

const CHECKS = [
	['lint', ['lint']],
	['types', ['typecheck', 'types', 'check-types', 'tsc']],
	['tests', ['test']],
];

const { values, positionals } = options(USAGE, {
	run: { type: 'boolean' },
	timeout: { type: 'string', default: '900' },
	json: { type: 'boolean' },
});
const root = path.resolve(positionals[0] ?? '.');
const manifest = path.join(root, 'package.json');
const scripts = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {}) : {};
let tree;
try {
	tree = {
		branch: git(root, 'branch', '--show-current') || 'detached',
		uncommitted: git(root, 'status', '--porcelain').split('\n').filter(Boolean).length,
	};
} catch {
	tree = undefined;
}

const checks = CHECKS.map(([name, candidates]) => {
	const script = candidates.find((candidate) => scripts[candidate]);
	if (!script) return { name, state: 'missing' };
	if (!values.run) return { name, script, state: 'not run' };
	const started = Date.now();
	const result = spawnSync('npm', ['run', '--silent', script], {
		cwd: root,
		encoding: 'utf8',
		timeout: Number(values.timeout) * 1000,
		maxBuffer: 256 * 1024 * 1024,
		shell: process.platform === 'win32',
	});
	const state = result.status === 0 ? 'passed' : result.error?.code === 'ETIMEDOUT' ? 'timed out' : 'failed';
	const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim().split('\n');
	return {
		name,
		script,
		state,
		seconds: Math.round((Date.now() - started) / 1000),
		...(state === 'passed' ? {} : { output: output.slice(-15) }),
	};
});
const failing = checks.filter((check) => check.state === 'failed' || check.state === 'timed out');
const verdict = !values.run
	? 'not run'
	: failing.length
		? `failing: ${failing.map((check) => check.name).join(', ')}`
		: checks.some((check) => check.state === 'passed')
			? 'healthy'
			: 'no checks to run';
const report = { folder: root, ...(tree ? { git: tree } : {}), checks, verdict };

if (values.json) console.log(JSON.stringify(report, null, 2));
else {
	console.log(root);
	console.log(tree ? `git: ${tree.branch}, ${tree.uncommitted} uncommitted files` : 'git: not a repository');
	for (const check of checks) {
		const script = check.script ? `npm run ${check.script}` : 'no script';
		console.log(`${check.name.padEnd(6)} ${script.padEnd(22)} ${check.state}${check.seconds === undefined ? '' : ` in ${check.seconds}s`}`);
		for (const line of check.output ?? []) console.log(`       | ${line}`);
	}
	console.log(`verdict: ${verdict}`);
}
process.exit(failing.length ? 1 : 0);
