import { app } from 'electron';
import type { LoggerService } from '../shared';
import { readLoginEnvironment } from './login';

type ShellEnvironmentReader = (shell: string) => Promise<Readonly<Record<string, string>>>;

const loginEnvironmentTimeout = 5000;
const loginEnvironmentRetry = 60_000;
// Set by Electron, Node, the dev server or the app itself, not by the user.
const APP_INTERNAL =
	/^(?:ELECTRON_.*|CHROME_.*|VITE_.*|KUCEDR_.*|npm_.*|NODE_OPTIONS|NODE_PATH|NODE_ENV|NODE_CHANNEL_FD|INIT_CWD|ORIGINAL_XDG_CURRENT_DESKTOP)$/i;
// Set by the editor terminal or Claude Code session the app was started from; a Claude Code in this terminal would
// connect to that editor's IDE server instead and report it disconnected.
const LAUNCHER = /^(?:VSCODE_.*|CLAUDE_CODE_SSE_PORT|CLAUDECODE|ENABLE_IDE_INTEGRATION|TERM_PROGRAM_VERSION)$/;
// Set by the terminal the app was started from, which a program here would take this one for and use what only that one has.
const TERMINAL = /^(?:KITTY_.*|GHOSTTY_.*|WEZTERM_.*|ITERM_.*|LC_TERMINAL(?:_VERSION)?|ALACRITTY_.*|KONSOLE_.*|WARP_.*|WT_SESSION|WT_PROFILE_ID|VTE_VERSION|TMUX|TMUX_PANE)$/;

export class EnvironmentManager {
	private login: Readonly<Record<string, string>> = {};
	private first?: Promise<void>;
	private pause = loginEnvironmentRetry;

	constructor(
		private readonly logger: Pick<LoggerService, 'warn'>,
		private readonly platform: NodeJS.Platform = process.platform,
		private readonly environment: NodeJS.ProcessEnv = process.env,
		private readonly readShellEnvironment: ShellEnvironmentReader = readLoginEnvironment
	) {}

	async get(shell: string): Promise<Record<string, string>> {
		const inherited = this.toStringRecord(this.environment);

		if (this.platform === 'darwin') await (this.first ??= this.read(shell));

		return {
			...Object.fromEntries(Object.entries({ ...inherited, ...this.login }).filter(([name]) => !LAUNCHER.test(name) && !TERMINAL.test(name))),
			TERM: 'xterm-256color',
			COLORTERM: 'truecolor',
			TERM_PROGRAM: app.getName(),
		};
	}

	private read(shell: string): Promise<void> {
		return Promise.race([
			this.readShellEnvironment(shell),
			new Promise<never>((_, reject) => {
				setTimeout(
					() => reject(new Error(`No answer from ${shell} within ${loginEnvironmentTimeout / 1000}s`)),
					loginEnvironmentTimeout
				).unref();
			}),
		]).then(
			(login) => {
				this.login = login;
			},
			(error: unknown) => {
				this.logger.warn('EnvironmentManager', 'Unable to read the login-shell environment', {
					error: error instanceof Error ? error.message : String(error),
				});
				setTimeout(() => void this.read(shell), this.pause).unref();
				this.pause *= 2;
			}
		);
	}

	private toStringRecord(environment: NodeJS.ProcessEnv): Record<string, string> {
		const record = Object.fromEntries(
			Object.entries(environment).filter((entry): entry is [string, string] => {
				return typeof entry[1] === 'string' && !APP_INTERNAL.test(entry[0]);
			})
		);
		// Electron on Linux replaces the desktop name and keeps the user's in this variable.
		const desktop = environment.ORIGINAL_XDG_CURRENT_DESKTOP;
		if (desktop) record.XDG_CURRENT_DESKTOP = desktop;
		return record;
	}
}
