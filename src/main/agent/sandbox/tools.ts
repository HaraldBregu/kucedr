import os from 'node:os';
import path from 'node:path';
import { userDataLocation } from '../../shared/user_data_location';
import { isPathWithin } from '../permissions/permissions_path';

const TOOLCHAIN = [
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
const PERSONAL = ['Desktop', 'Documents', 'Downloads', 'Movies', 'Music', 'Pictures', 'Public', 'Videos'];

export function toolFolders(): string[] {
	const home = os.homedir();
	const data = userDataLocation();
	const personal = (folder: string): boolean =>
		folder === home || PERSONAL.some((name) => folder === path.join(home, name));
	const programs = (process.env.PATH ?? '')
		.split(path.delimiter)
		.filter((entry) => path.isAbsolute(entry))
		.map((entry) => path.resolve(entry))
		.filter((folder) => !personal(folder) && isPathWithin(home, folder))
		.flatMap((folder) =>
			path.basename(folder) === 'bin' && !personal(path.dirname(folder)) ? [folder, path.dirname(folder)] : [folder]
		);
	return [
		...TOOLCHAIN.map((name) => path.join(home, name)),
		...(process.platform === 'darwin' ? LIBRARY.map((name) => path.join(home, 'Library', name)) : []),
		...(isPathWithin(home, data) ? [data] : []),
		...programs,
	];
}
