import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const script = path.resolve(__dirname, '../../../../scripts/audit.mjs');
const home = mkdtempSync(path.join(tmpdir(), 'kucedr-audit-'));
const known = path.join(home, 'advisories.json');

// Stands in for npm: prints what the test gives it and exits as npm audit does.
const run = (reply: string, code: number, args: string[] = []): { status: number | null; output: string } => {
	writeFileSync(path.join(home, 'reply'), reply);
	writeFileSync(path.join(home, 'npm'), `#!/bin/sh\necho "$@" > "${home}/asked"\ncat "${home}/reply"\nexit ${code}\n`);
	chmodSync(path.join(home, 'npm'), 0o755);
	const result = spawnSync(process.execPath, [script, '--known', known, ...args], {
		encoding: 'utf8',
		env: { ...process.env, PATH: `${home}${path.delimiter}${process.env.PATH}` },
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
};
const advisory = (id: string, severity: string, name = 'left-pad'): object => ({
	source: 1,
	name,
	title: `${name} does something bad`,
	url: `https://github.com/advisories/${id}`,
	severity,
});
const audit = (...found: { id: string; severity: string }[]): string =>
	JSON.stringify({
		auditReportVersion: 2,
		vulnerabilities: {
			'left-pad': { name: 'left-pad', severity: 'high', via: found.map((item) => advisory(item.id, item.severity)) },
			wrapper: { name: 'wrapper', severity: 'high', via: ['left-pad'] },
		},
		metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: found.length, critical: 0, total: found.length } },
	});

const test = process.platform === 'win32' ? it.skip : it;

beforeEach(() => writeFileSync(known, JSON.stringify({ level: 'high', known: [{ id: 'GHSA-known-0000-0000' }] })));
afterAll(() => rmSync(home, { recursive: true, force: true }));

test('passes when every advisory at the level is a known one, and audits what ships', () => {
	const result = run(audit({ id: 'GHSA-known-0000-0000', severity: 'high' }), 1);

	expect(result.status).toBe(0);
	expect(result.output).toContain('GHSA-known-0000-0000');
	expect(spawnSync('cat', [path.join(home, 'asked')], { encoding: 'utf8' }).stdout).toContain('--omit=dev');
});

test('fails with 1 on an advisory at the level that is not known, and names it', () => {
	const result = run(
		audit({ id: 'GHSA-known-0000-0000', severity: 'high' }, { id: 'GHSA-fresh-1111-1111', severity: 'critical' }),
		1
	);

	expect(result.status).toBe(1);
	expect(result.output).toMatch(/new.*GHSA-fresh-1111-1111/s);
});

test('does not fail on an advisory below the level', () => {
	expect(run(audit({ id: 'GHSA-minor-2222-2222', severity: 'moderate' }), 1).status).toBe(0);
});

test('only reports with --report, whatever is found', () => {
	const result = run(audit({ id: 'GHSA-fresh-1111-1111', severity: 'critical' }), 1, ['--report']);

	expect(result.status).toBe(0);
	expect(result.output).toContain('GHSA-fresh-1111-1111');
	expect(spawnSync('cat', [path.join(home, 'asked')], { encoding: 'utf8' }).stdout).not.toContain('--omit=dev');
});

test.each([
	['an error from the registry', JSON.stringify({ message: 'request to registry failed', error: { summary: '', detail: '' } })],
	['output that is not a report', 'npm error network down'],
	['no output', ''],
])('fails with 2 when the audit could not run: %s', (_name, reply) => {
	for (const args of [[], ['--report']]) {
		const result = run(reply, 1, args);

		expect(result.status).toBe(2);
		expect(result.output).toContain('could not run');
	}
});

test('says when a known advisory is no longer reported', () => {
	const result = run(audit(), 0);

	expect(result.status).toBe(0);
	expect(result.output).toMatch(/no longer reported.*GHSA-known-0000-0000/is);
});
