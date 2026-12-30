import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readLoginEnvironment } from '../../../../src/main/terminal/login';

let root: string;
const shell = (startup: string): string => {
	const file = path.join(root, 'shell');
	writeFileSync(file, `#!/bin/bash\n${startup}\neval "$2"\n`);
	chmodSync(file, 0o755);
	return file;
};
const gone = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return false;
	} catch {
		return true;
	}
};

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'login-shell-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('reads what the startup files set and nothing they print', async () => {
	const environment = await readLoginEnvironment(shell('echo "Welcome=back"; export NVM_DIR=/home/ada/.nvm QUERY="a=b=c"; echo LATE=1 >&2'));
	expect(environment).toMatchObject({ NVM_DIR: '/home/ada/.nvm', QUERY: 'a=b=c', DISABLE_AUTO_UPDATE: 'true' });
	expect(environment).not.toHaveProperty('Welcome');
	expect(environment).not.toHaveProperty('LATE');
});

it('fails with a shell that fails or is not there', async () => {
	await expect(readLoginEnvironment(shell('exit 3'))).rejects.toThrow('exited with 3');
	await expect(readLoginEnvironment(path.join(root, 'none'))).rejects.toThrow('ENOENT');
});

it('ends a shell that never finishes, with what it started', async () => {
	const pid = path.join(root, 'pid');
	const file = shell(`sleep 60 & echo $! > '${pid}'; wait`);
	await expect(readLoginEnvironment(file, 500)).rejects.toThrow('exited with SIGKILL');
	const child = Number(readFileSync(pid, 'utf8'));
	for (let tries = 0; !gone(child) && tries < 100; tries += 1) await new Promise((resolve) => setTimeout(resolve, 20));
	expect(gone(child)).toBe(true);
});
