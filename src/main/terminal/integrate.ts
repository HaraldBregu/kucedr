import { accessSync, constants } from 'node:fs';
import path from 'node:path';
import { resourceRoot } from '../shared/resource_root';
import type { DetectedShell } from './shell';

// How a zsh or bash starts so that it marks its prompts, commands and their output for the terminal and tells it the folder it
// is in, from the app's own scripts, which read the user's startup files as the shell would. Any other shell, and one whose
// scripts cannot be read, starts as it is; fish marks them by itself.
// ponytail: no script for PowerShell, whose commands show without marks.
export function integrate(shell: DetectedShell, environment: Readonly<Record<string, string>>): { readonly args: string[]; readonly env: Record<string, string> } {
	const folder = path.join(resourceRoot(), 'resources', 'terminal');
	const name = path.basename(shell.executable);
	const plain = { args: shell.args, env: {} };
	const files = { zsh: ['zsh/.zshenv', 'zsh/hooks.zsh'], bash: ['bash/init.bash'] }[name];
	if (!files) return plain;
	try {
		for (const file of files) accessSync(path.join(folder, file), constants.R_OK);
	} catch {
		return plain;
	}
	if (name === 'bash')
		return { args: ['--init-file', path.join(folder, 'bash', 'init.bash')], env: shell.args.includes('-l') ? { KUCEDR_LOGIN: '1' } : {} };
	return { args: shell.args, env: { ZDOTDIR: path.join(folder, 'zsh'), ...(environment.ZDOTDIR === undefined ? {} : { KUCEDR_ZDOTDIR: environment.ZDOTDIR }) } };
}
