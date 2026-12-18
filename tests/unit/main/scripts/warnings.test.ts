import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const script = path.resolve(__dirname, '../../../../scripts/warnings.mjs');
const home = mkdtempSync(path.join(tmpdir(), 'kucedr-warnings-'));
const recorded = path.join(home, 'warnings.json');
const results = path.join(home, 'eslint.json');

const message = (ruleId: string, severity = 1): object => ({ ruleId, severity, message: 'x', line: 1, column: 1 });
const run = (messages: object[]): { status: number | null; output: string } => {
	writeFileSync(results, JSON.stringify([{ filePath: '/repo/src/a.ts', messages }]));
	const result = spawnSync(process.execPath, [script, '--recorded', recorded, '--from', results], { encoding: 'utf8' });
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

beforeEach(() =>
	writeFileSync(
		recorded,
		JSON.stringify({ groups: { behaviour: { 'react-hooks/exhaustive-deps': 2 }, tooling: { 'react-refresh/only-export-components': 1 } } })
	)
);
afterAll(() => rmSync(home, { recursive: true, force: true }));

it('passes at the recorded numbers and lists them by group', () => {
	const result = run([
		message('react-hooks/exhaustive-deps'),
		message('react-hooks/exhaustive-deps'),
		message('react-refresh/only-export-components'),
	]);

	expect(result.status).toBe(0);
	expect(result.output).toMatch(/behaviour[\s\S]*react-hooks\/exhaustive-deps[\s\S]*tooling[\s\S]*react-refresh/);
});

it('fails when a rule has more warnings than recorded', () => {
	const result = run([
		message('react-hooks/exhaustive-deps'),
		message('react-hooks/exhaustive-deps'),
		message('react-hooks/exhaustive-deps'),
	]);

	expect(result.status).toBe(1);
	expect(result.output).toMatch(/react-hooks\/exhaustive-deps.*3.*2/);
});

it('fails on a warning from a rule that is not recorded, and on any error', () => {
	expect(run([message('no-console')]).status).toBe(1);
	expect(run([message('no-undef', 2)]).status).toBe(1);
});

it('passes with fewer warnings and says the record can be lowered', () => {
	const result = run([message('react-hooks/exhaustive-deps')]);

	expect(result.status).toBe(0);
	expect(result.output).toContain('lower');
});

it('fails with 2 when the lint results cannot be read', () => {
	writeFileSync(results, 'eslint crashed');
	const result = spawnSync(process.execPath, [script, '--recorded', recorded, '--from', results], { encoding: 'utf8' });

	expect(result.status).toBe(2);
	expect(`${result.stdout}${result.stderr}`).toContain('could not run');
});
