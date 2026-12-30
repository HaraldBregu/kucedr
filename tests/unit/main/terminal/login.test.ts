import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

it('keeps a variable of several lines whole', async () => {
	const environment = await readLoginEnvironment(shell(`export PEM=$'-----BEGIN KEY-----\\nA=1\\n-----END KEY-----' AFTER=1`));
	expect(environment).toMatchObject({ PEM: '-----BEGIN KEY-----\nA=1\n-----END KEY-----', AFTER: '1' });
	expect(environment).not.toHaveProperty('A');
});

it('reads one variable a line from an env that knows no other way', async () => {
	const environment = await readLoginEnvironment(shell(`printf '#!/bin/sh\\n[ "$1" = -0 ] && exit 1\\nexec /usr/bin/env\\n' > '${root}/env'; chmod +x '${root}/env'; export PATH="${root}:$PATH" EDITOR=vim`));
	expect(environment).toMatchObject({ EDITOR: 'vim' });
});

it('gives the shell nothing the app or what started it set for itself', async () => {
	const ours = { KUCEDR_TERMINAL_TOKEN: 'secret', ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: '--no-warnings', VITE_KEY: 'x', npm_config_registry: 'x' };
	const before = Object.fromEntries(Object.keys(ours).map((name) => [name, process.env[name]]));
	Object.assign(process.env, ours, { LOGIN_TEST: 'theirs' });
	try {
		const environment = await readLoginEnvironment(shell(':'));
		expect(environment).toMatchObject({ LOGIN_TEST: 'theirs' });
		for (const name of Object.keys(ours)) expect(environment).not.toHaveProperty(name);
	} finally {
		delete process.env.LOGIN_TEST;
		for (const [name, value] of Object.entries(before)) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
	}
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

it('starts no shell once the app has ended', async () => {
	const once = jest.spyOn(process, 'once').mockReturnThis();
	try {
		let late = readLoginEnvironment;
		jest.isolateModules(() => {
			late = jest.requireActual<typeof import('../../../../src/main/terminal/login')>('../../../../src/main/terminal/login').readLoginEnvironment;
		});
		for (const [event, listener] of once.mock.calls) if (event === 'exit') (listener as () => void)();
		const ran = path.join(root, 'ran');
		void late(shell(`touch '${ran}'`)).catch(() => undefined);
		await new Promise((resolve) => setTimeout(resolve, 500));
		expect(existsSync(ran)).toBe(false);
	} finally {
		once.mockRestore();
	}
});
