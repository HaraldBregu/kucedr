import path from 'node:path';

export const CONFIG_NAMES = [
	'.git',
	'.claude',
	'.codex',
	'.pi',
	'.vscode',
	'.idea',
	'.mcp.json',
	'.gitconfig',
	'.gitmodules',
	'.ripgreprc',
	'.bashrc',
	'.bash_profile',
	'.zshrc',
	'.zprofile',
	'.profile',
];

export function isConfigTarget(target: string): boolean {
	return target
		.toLowerCase()
		.split(path.sep)
		.some((name) => CONFIG_NAMES.includes(name.replace(/[. ]+$/, '')));
}
