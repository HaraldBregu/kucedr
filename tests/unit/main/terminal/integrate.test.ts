import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { integrate } from '../../../../src/main/terminal/integrate';

const scripts = path.join(process.cwd(), 'resources', 'terminal');

it('starts zsh with the scripts of the app and keeps the startup folder of the user for them', () => {
	const zsh = { executable: '/bin/zsh', args: ['-l'] };
	expect(integrate(zsh, {})).toEqual({ args: ['-l'], env: { ZDOTDIR: path.join(scripts, 'zsh') } });
	expect(integrate(zsh, { ZDOTDIR: '/home/ada/.zsh' }).env).toEqual({ ZDOTDIR: path.join(scripts, 'zsh'), KUCEDR_ZDOTDIR: '/home/ada/.zsh' });
});

it('starts bash with its own file in place of the login flag, which the file makes up for', () => {
	const args = ['--init-file', path.join(scripts, 'bash', 'init.bash')];
	expect(integrate({ executable: '/usr/bin/bash', args: ['-l'] }, {})).toEqual({ args, env: { KUCEDR_LOGIN: '1' } });
	expect(integrate({ executable: '/usr/bin/bash', args: [] }, {})).toEqual({ args, env: {} });
});

it('leaves another shell, and one whose scripts are missing, as it is', () => {
	expect(integrate({ executable: '/opt/homebrew/bin/fish', args: ['-l'] }, { ZDOTDIR: '/x' })).toEqual({ args: ['-l'], env: {} });
	const root = jest.spyOn(app, 'getAppPath').mockReturnValue('/nonexistent');
	try {
		expect(integrate({ executable: '/bin/zsh', args: ['-l'] }, {})).toEqual({ args: ['-l'], env: {} });
	} finally {
		root.mockRestore();
	}
});

describe('a bash started so', () => {
	let home: string;
	const run = (args: string[], ...lines: string[]): string => {
		const { args: own, env } = integrate({ executable: '/bin/bash', args }, {});
		const { stdout, stderr } = spawnSync('/bin/bash', [...own, '-i'], {
			cwd: home,
			env: { HOME: home, PATH: '/usr/bin:/bin', TERM: 'xterm-256color', HISTFILE: '', ...env },
			input: `${lines.join('\n')}\nexit\n`,
			encoding: 'utf8',
		});
		return stderr + stdout;
	};

	beforeEach(() => {
		home = realpathSync(mkdtempSync(path.join(tmpdir(), 'bash-home-')));
	});
	afterEach(() => rmSync(home, { recursive: true, force: true }));

	it('marks each prompt with how the command before it ended', () => {
		const printed = run([], 'true', 'false', '(exit 7)');
		// eslint-disable-next-line no-control-regex
		const codes = [...printed.matchAll(/\x1b\]133;D;(\d+)\x07\x1b\]133;A\x07/g)].map((match) => match[1]);
		expect(codes.slice(1)).toEqual(['0', '1', '7']);
	});

	it('tells the folder it is in, whatever its name holds', () => {
		mkdirSync(path.join(home, 'a;b 100%'));
		const printed = run([], "cd 'a;b 100%'");
		expect(printed).toContain(`\x1b]7;file://${home}\x07`);
		expect(printed).toContain(`\x1b]7;file://${home}/a%3bb 100%25\x07`);
	});

	it('still reads the startup files of the user, those of a login shell too', () => {
		writeFileSync(path.join(home, '.bashrc'), 'export FROM=rc\n');
		writeFileSync(path.join(home, '.bash_profile'), 'export FROM=profile\n');
		expect(run([], 'echo "from=$FROM"')).toContain('from=rc\n');
		const login = run(['-l'], 'echo "from=$FROM login=${KUCEDR_LOGIN-none}"');
		expect(login).toContain('from=profile login=none\n');
	});
});
