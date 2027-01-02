import { ShellDetector } from '../../../../src/main/terminal/shell';

it('uses the configured Unix shell and login mode on macOS', () => {
	const detector = new ShellDetector(
		'darwin',
		{ SHELL: '/opt/homebrew/bin/fish' },
		(executable) => executable === '/opt/homebrew/bin/fish'
	);

	expect(detector.detect()).toEqual({
		executable: '/opt/homebrew/bin/fish',
		args: ['-l'],
	});
});

it('prefers PowerShell 7 when it is available on Windows PATH', () => {
	const detector = new ShellDetector(
		'win32',
		{ PATH: 'C:\\Tools;C:\\Windows\\System32', SystemRoot: 'C:\\Windows' },
		(executable) => executable === 'C:\\Tools\\pwsh.exe'
	);

	expect(detector.detect()).toEqual({ executable: 'C:\\Tools\\pwsh.exe', args: ['-NoLogo'] });
});

it('goes on to a shell that is there when that of the user is not', () => {
	expect(new ShellDetector('linux', { SHELL: '/usr/bin/gone' }, (executable) => executable === '/bin/bash').detect()).toEqual({ executable: '/bin/bash', args: [] });
	expect(() => new ShellDetector('linux', {}, () => false).detect()).toThrow('No supported shell executable was found.');
});

it('lists each installed shell once by its name, that of the user first', () => {
	const there = ['/usr/local/bin/fish', '/bin/zsh', '/bin/bash', '/opt/homebrew/bin/bash', '/usr/bin/fish'];
	const detector = new ShellDetector('darwin', { SHELL: '/usr/local/bin/fish' }, (executable) => there.includes(executable));
	const list = detector.list();
	expect(list.map((shell) => detector.name(shell))).toEqual(['fish', 'zsh', 'bash']);
	expect(list.map(({ executable }) => executable)).toEqual(['/usr/local/bin/fish', '/bin/zsh', '/opt/homebrew/bin/bash']);
	expect(list.every(({ args }) => args[0] === '-l')).toBe(true);
});

it('falls back to Windows PowerShell and the command prompt', () => {
	const powershell = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
	const cmd = 'C:\\Windows\\System32\\cmd.exe';
	const detector = new ShellDetector('win32', { Path: 'C:\\Tools', ComSpec: cmd }, (executable) => [powershell, cmd].includes(executable));
	expect(detector.list()).toEqual([
		{ executable: powershell, args: ['-NoLogo'] },
		{ executable: cmd, args: [] },
	]);
	expect(detector.list().map((shell) => detector.name(shell))).toEqual(['powershell', 'cmd']);
	expect(() => new ShellDetector('win32', {}, () => false).detect()).toThrow('PowerShell and Command Prompt are unavailable.');
});
