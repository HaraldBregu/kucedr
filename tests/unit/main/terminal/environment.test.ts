import { EnvironmentManager } from '../../../../src/main/terminal/environment';

it('merges the macOS login-shell environment without losing inherited values', async () => {
	const logger = { warn: jest.fn() };
	const readShellEnvironment = jest.fn(async () => ({
		PATH: '/opt/homebrew/bin:/usr/bin',
		NVM_DIR: '/Users/test/.nvm',
		TERM: 'screen',
	}));
	const manager = new EnvironmentManager(
		logger as never,
		'darwin',
		{ PATH: '/usr/bin', EDITOR: 'preserved' },
		readShellEnvironment
	);

	await expect(manager.get('/bin/zsh')).resolves.toMatchObject({
		PATH: '/opt/homebrew/bin:/usr/bin',
		NVM_DIR: '/Users/test/.nvm',
		EDITOR: 'preserved',
		TERM: 'xterm-256color',
		COLORTERM: 'truecolor',
		TERM_PROGRAM: 'Kucedr',
	});
	expect(readShellEnvironment).toHaveBeenCalledWith('/bin/zsh');
});

it('falls back to the inherited environment when shell discovery fails', async () => {
	const logger = { warn: jest.fn() };
	const manager = new EnvironmentManager(
		logger as never,
		'darwin',
		{ PATH: '/usr/bin' },
		async () => {
			throw new Error('shell failed');
		}
	);

	await expect(manager.get('/bin/zsh')).resolves.toMatchObject({ PATH: '/usr/bin' });
	expect(logger.warn).toHaveBeenCalledTimes(1);
});

it('keeps out what the app, the program it was started from and another terminal set', async () => {
	const ours = {
		KUCEDR_TERMINAL_TOKEN: 'secret',
		KUCEDR_E2E_DATA_ROOT: '/tmp/x',
		ELECTRON_RUN_AS_NODE: '1',
		VITE_KEY: 'x',
		NODE_OPTIONS: '--inspect',
		npm_config_registry: 'x',
		CLAUDECODE: '1',
		CLAUDE_CODE_SSE_PORT: '1',
		VSCODE_PID: '1',
		TERM_PROGRAM_VERSION: '3',
		ITERM_SESSION_ID: 'x',
		TMUX: 'x',
	};
	const manager = new EnvironmentManager({ warn: jest.fn() }, 'darwin', { ...ours, HOME: '/home/ada' }, async () => ({ VSCODE_IPC_HOOK: 'x', KITTY_WINDOW_ID: '1', GOPATH: '/go' }));
	const environment = await manager.get('/bin/zsh');
	expect(environment).toEqual({ HOME: '/home/ada', GOPATH: '/go', TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'Kucedr' });
});

it('gives back the desktop name of the user on Linux and asks no shell there', async () => {
	const read = jest.fn();
	const manager = new EnvironmentManager({ warn: jest.fn() }, 'linux', { XDG_CURRENT_DESKTOP: 'Unity', ORIGINAL_XDG_CURRENT_DESKTOP: 'KDE' }, read);
	const environment = await manager.get('/bin/bash');
	expect(environment).toMatchObject({ XDG_CURRENT_DESKTOP: 'KDE' });
	expect(environment).not.toHaveProperty('ORIGINAL_XDG_CURRENT_DESKTOP');
	expect(read).not.toHaveBeenCalled();
});

describe('a login shell that takes too long', () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it('is waited for once, for five seconds, and asked again in the background', async () => {
		const logger = { warn: jest.fn() };
		const read = jest.fn((): Promise<Record<string, string>> => new Promise(() => undefined));
		const manager = new EnvironmentManager(logger, 'darwin', { PATH: '/usr/bin' }, read);
		const first = manager.get('/bin/zsh');
		const beside = manager.get('/bin/zsh');
		await jest.advanceTimersByTimeAsync(5000);
		await expect(first).resolves.toMatchObject({ PATH: '/usr/bin' });
		await expect(beside).resolves.toMatchObject({ PATH: '/usr/bin' });
		expect(read).toHaveBeenCalledTimes(1);
		expect(logger.warn).toHaveBeenCalledTimes(1);

		read.mockResolvedValue({ PATH: '/opt/homebrew/bin:/usr/bin' });
		await expect(manager.get('/bin/zsh')).resolves.toMatchObject({ PATH: '/usr/bin' });
		expect(read).toHaveBeenCalledTimes(1);
		await jest.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledTimes(2);
		await expect(manager.get('/bin/zsh')).resolves.toMatchObject({ PATH: '/opt/homebrew/bin:/usr/bin' });
		await jest.advanceTimersByTimeAsync(600_000);
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('is asked less and less often', async () => {
		const read = jest.fn(async () => Promise.reject(new Error('broken')));
		const manager = new EnvironmentManager({ warn: jest.fn() }, 'darwin', {}, read);
		await manager.get('/bin/zsh');
		for (const [ms, times] of [[60_000, 2], [119_000, 2], [1000, 3], [239_000, 3], [1000, 4]]) {
			await jest.advanceTimersByTimeAsync(ms);
			expect(read).toHaveBeenCalledTimes(times);
		}
	});
});
