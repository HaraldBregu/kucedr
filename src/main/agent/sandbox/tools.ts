import os from 'node:os';
import path from 'node:path';
import { userDataLocation } from '../../shared/user_data_location';
import { isPathWithin } from '../permissions/permissions_path';

// The folders and files in the home folder that programs need to start and build: shells, version managers,
// package caches and toolchains. Every other place in the home folder stays closed until the user opens it.
const HOME = [
	'.profile', '.bashrc', '.bash_profile', '.bash_login', '.zshenv', '.zprofile', '.zshrc', '.zlogin', '.inputrc',
	'.gitconfig', '.gitignore', '.gitignore_global', '.gitattributes', '.editorconfig', '.terminfo', '.vimrc', '.vim',
	'.cache', '.nvm', '.volta', '.fnm', '.bun', '.deno', '.npm', '.npm-global', '.yarn', '.yarnrc', '.pnpm-store',
	'.node-gyp', '.electron-gyp', '.nvmrc', '.node-version', '.pyenv', '.conda', '.condarc', '.python-version', '.pip',
	'.matplotlib', '.rbenv', '.rvm', '.gem', '.gemrc', '.bundle', '.ruby-version', '.cargo', '.rustup', '.sdkman',
	'.gradle', '.m2', '.jdks', '.sbt', '.ivy2', '.android', '.ghcup', '.cabal', '.stack', '.opam', '.julia', '.mix',
	'.hex', '.pub-cache', '.swiftpm', '.dotnet', '.nuget', '.asdf', '.tool-versions', '.nix-profile', '.nix-defexpr',
	'.terraform.d',
	...['git', 'pip', 'pypoetry', 'uv', 'yarn', 'pnpm', 'go', 'mise', 'direnv', 'matplotlib', 'fontconfig', 'ruff'].map(
		(name) => path.join('.config', name)
	),
	...['bin', 'lib', 'pipx', 'state/mise'].map((name) => path.join('.local', name)),
	...['uv', 'pnpm', 'mise', 'fnm', 'pipx', 'virtualenvs', 'gem'].map((name) => path.join('.local', 'share', name)),
];
const LIBRARY = ['Caches', 'Developer', 'Python', 'pnpm', 'Java', 'Android', 'org.swift.swiftpm'];

export function toolFolders(): string[] {
	const home = os.homedir();
	const data = userDataLocation();
	return [
		...HOME.map((name) => path.join(home, name)),
		...(process.platform === 'darwin' ? LIBRARY.map((name) => path.join(home, 'Library', name)) : []),
		...(isPathWithin(home, data) ? [data] : []),
	];
}
