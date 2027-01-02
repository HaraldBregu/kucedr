import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { removeOutputs } from '../../../../src/main/runs/outputs';

const before = process.env.KUCEDR_E2E_DATA_ROOT;
let root: string;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'kucedr-outputs-'));
	process.env.KUCEDR_E2E_DATA_ROOT = root;
});
afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(root, { recursive: true, force: true });
});

it('removes all that commands left in their temporary folder at the start, not what a link there leads to', async () => {
	const sandbox = path.join(root, 'sandbox');
	const kept = path.join(root, 'kept.txt');
	mkdirSync(path.join(sandbox, 'pack', 'deep'), { recursive: true });
	for (const file of [kept, path.join(sandbox, 'bash-a-1.log'), path.join(sandbox, 'token.txt'), path.join(sandbox, 'pack', 'deep', 'a.txt')]) writeFileSync(file, 'x');
	symlinkSync(root, path.join(sandbox, 'link'), 'junction');

	removeOutputs();

	while (readdirSync(sandbox).length) await new Promise((next) => setTimeout(next, 5));
	expect(existsSync(kept)).toBe(true);
});
