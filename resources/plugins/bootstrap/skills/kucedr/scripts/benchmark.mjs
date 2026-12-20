#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { git } from './lib/git.mjs';
import { options } from './lib/options.mjs';

const USAGE = `Usage: node benchmark.mjs --task <id> --contender <id> --fixture <repo> [options] -- '<command>'

One benchmark run for a benchmarks/ folder: a throwaway clone of the fixture, the contender's
command inside it under a wall-clock cap, then the diff, the transcript and a result file.
Without --run it prints the plan and does nothing.

  --task <id>         the task id, such as A2
  --contender <id>    the contender id, such as CC or CX
  --fixture <repo>    the fixture repository to clone (a path or a URL); it is never changed
  --commit <ref>      the pinned commit to check out (default: the fixture's HEAD)
  --rep <n>           the repetition number (default: 1)
  --cap <seconds>     the wall-clock cap; the command and what it started are stopped at the cap
                      (default: 1800)
  --accept <command>  the acceptance command, run in the clone after the contender; its exit
                      code is the pass or fail
  --dir <folder>      the benchmarks folder (default: ./benchmarks, else the current folder)
  --run               do the run
  -- '<command>'      the contender's non-interactive command as one quoted string, run by the
                      shell in the clone with RUN_ID and RUN_HOME (an empty folder for its
                      config) set

Output with --run, under <dir>: runs/<run>/repo (the clone) and runs/<run>/home, and in
results/raw the files <run>.json (run id, fixture, times, exit reason, wall clock, files and
lines changed, pass), <run>.log (the transcript), <run>.diff and, with --accept,
<run>.acceptance.log. A run id is <task>__<contender>__r<n>; one that exists is never
overwritten. Tokens and cost are not measured here: add them from the contender's own usage.

Example: node benchmark.mjs --task P0 --contender CX --fixture ./fixtures/cart --cap 600 \\
  --accept "npm test" --run -- 'CODEX_HOME=$RUN_HOME codex exec "Fix the rounding bug" --json'`;

const { values, positionals } = options(USAGE, {
	task: { type: 'string' },
	contender: { type: 'string' },
	fixture: { type: 'string' },
	commit: { type: 'string' },
	rep: { type: 'string', default: '1' },
	cap: { type: 'string', default: '1800' },
	accept: { type: 'string' },
	dir: { type: 'string' },
	run: { type: 'boolean' },
});
const [command] = positionals;
if (!values.task || !values.contender || !values.fixture || positionals.length !== 1) {
	console.error(`--task, --contender, --fixture and one quoted command after -- are required.\n\n${USAGE}`);
	process.exit(2);
}
const root = path.resolve(values.dir ?? (existsSync('benchmarks') ? 'benchmarks' : '.'));
const id = `${values.task}__${values.contender}__r${values.rep}`;
const folder = path.join(root, 'runs', id);
const repo = path.join(folder, 'repo');
const home = path.join(folder, 'home');
const raw = path.join(root, 'results', 'raw');
const artifact = (extension) => path.join(raw, `${id}.${extension}`);
const fixture = existsSync(values.fixture) ? path.resolve(values.fixture) : values.fixture;

if (!values.run) {
	console.log(
		[
			`Plan for ${id} (nothing done; add --run):`,
			`1. git clone ${fixture} ${repo}${values.commit ? `, checked out at ${values.commit}` : ''}`,
			`2. in the clone, with RUN_HOME=${home}, capped at ${values.cap}s: ${command}`,
			`3. save the transcript to ${artifact('log')} and the diff to ${artifact('diff')}`,
			...(values.accept ? [`4. acceptance in the clone: ${values.accept} -> ${artifact('acceptance.log')}`] : []),
			`${values.accept ? 5 : 4}. write ${artifact('json')}`,
		].join('\n')
	);
	process.exit(0);
}
if (existsSync(folder) || existsSync(artifact('json'))) {
	console.error(`${id} already exists under ${root}. Use another --rep; a run is never overwritten.`);
	process.exit(2);
}

mkdirSync(home, { recursive: true });
mkdirSync(raw, { recursive: true });
git(folder, 'clone', '--quiet', fixture, repo);
if (values.commit) git(repo, 'checkout', '--quiet', values.commit);
const commit = git(repo, 'rev-parse', '--short', 'HEAD');

const started = new Date();
const transcript = createWriteStream(artifact('log'));
const child = spawn(command, {
	cwd: repo,
	shell: true,
	detached: process.platform !== 'win32',
	stdio: ['ignore', 'pipe', 'pipe'],
	env: { ...process.env, RUN_ID: id, RUN_HOME: home },
});
child.stdout.pipe(transcript, { end: false });
child.stderr.pipe(transcript, { end: false });
let capped = false;
const cap = setTimeout(() => {
	capped = true;
	if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
	else process.kill(-child.pid, 'SIGKILL');
}, Number(values.cap) * 1000);
const code = await new Promise((resolve) => child.on('close', resolve));
clearTimeout(cap);
transcript.end();
const ended = new Date();

git(repo, 'add', '--all');
writeFileSync(artifact('diff'), `${git(repo, 'diff', '--cached', '--binary', commit)}\n`);
const changes = git(repo, 'diff', '--cached', '--numstat', commit).split('\n').filter(Boolean).map((line) => line.split('\t'));
let pass = null;
if (values.accept) {
	const acceptance = spawnSync(values.accept, { cwd: repo, shell: true, encoding: 'utf8' });
	writeFileSync(artifact('acceptance.log'), `${acceptance.stdout}${acceptance.stderr}`);
	pass = acceptance.status === 0;
}
const stamp = (date) => date.toISOString().replace(/\.\d+Z$/, 'Z');
const result = {
	run_id: id,
	task: values.task,
	contender: values.contender,
	fixture: { name: path.basename(fixture), commit },
	started_at: stamp(started),
	ended_at: stamp(ended),
	exit_reason: capped ? 'timeout' : code === 0 ? 'completed' : 'error',
	exit_code: code,
	metrics: { wall_clock_s: Math.round((ended - started) / 1000) },
	quality: {
		pass,
		files_touched: changes.length,
		lines_added: changes.reduce((total, [added]) => total + (Number(added) || 0), 0),
		lines_removed: changes.reduce((total, [, removed]) => total + (Number(removed) || 0), 0),
	},
	artifacts: {
		diff: `raw/${id}.diff`,
		transcript: `raw/${id}.log`,
		...(values.accept ? { acceptance: `raw/${id}.acceptance.log` } : {}),
	},
	command,
};
writeFileSync(artifact('json'), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
