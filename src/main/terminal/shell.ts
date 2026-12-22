import { accessSync, constants } from 'node:fs';
import path from 'node:path';

export interface DetectedShell {
	readonly executable: string;
	readonly args: string[];
}

type ExecutableCheck = (executable: string) => boolean;

const names = ['zsh', 'bash', 'fish', 'nu', 'pwsh'];
const folders = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'];

export class ShellDetector {
	constructor(
		private readonly platform: NodeJS.Platform = process.platform,
		private readonly environment: NodeJS.ProcessEnv = process.env,
		private readonly isExecutable: ExecutableCheck = (executable) => {
			try {
				accessSync(executable, constants.X_OK);
				return true;
			} catch {
				return false;
			}
		}
	) {}

	detect(): DetectedShell {
		if (this.platform === 'win32') return this.detectWindowsShell();

		const candidates = [this.environment.SHELL, '/bin/zsh', '/bin/bash', '/bin/sh'];
		const executable = candidates.find(
			(candidate): candidate is string => Boolean(candidate && this.isExecutable(candidate))
		);
		if (!executable) throw new Error('No supported shell executable was found.');
		return this.unixShell(executable);
	}

	// The shells installed here, one for each name, the user's own first.
	list(): DetectedShell[] {
		const found =
			this.platform === 'win32'
				? this.windowsShells()
				: names
						.flatMap((name) => folders.map((folder) => `${folder}/${name}`))
						.filter(this.isExecutable)
						.map((executable) => this.unixShell(executable));
		const all = [this.detect(), ...found];
		return all.filter((shell, index) => all.findIndex((other) => this.name(other) === this.name(shell)) === index);
	}

	name(shell: DetectedShell): string {
		return (this.platform === 'win32' ? path.win32 : path.posix).basename(shell.executable).replace(/\.exe$/i, '');
	}

	private unixShell(executable: string): DetectedShell {
		return { executable, args: this.platform === 'darwin' ? ['-l'] : [] };
	}

	private detectWindowsShell(): DetectedShell {
		const [first] = this.windowsShells();
		if (!first) throw new Error('PowerShell and Command Prompt are unavailable.');
		return first;
	}

	private windowsShells(): DetectedShell[] {
		const systemRoot = this.environment.SystemRoot ?? this.environment.WINDIR ?? 'C:\\Windows';
		const candidates = [
			'pwsh.exe',
			path.win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
			this.environment.ComSpec,
			path.win32.join(systemRoot, 'System32', 'cmd.exe'),
		];
		return candidates.flatMap((candidate) => {
			const executable = candidate && this.resolveWindowsExecutable(candidate);
			if (!executable) return [];
			const name = path.win32.basename(executable).toLowerCase();
			return [{ executable, args: name === 'pwsh.exe' || name === 'powershell.exe' ? ['-NoLogo'] : [] }];
		});
	}

	private resolveWindowsExecutable(candidate: string): string | undefined {
		if (path.win32.isAbsolute(candidate)) return this.isExecutable(candidate) ? candidate : undefined;
		const pathValue = this.environment.PATH ?? this.environment.Path ?? '';
		for (const directory of pathValue.split(';').filter(Boolean)) {
			const executable = path.win32.join(directory, candidate);
			if (this.isExecutable(executable)) return executable;
		}
		return undefined;
	}
}
