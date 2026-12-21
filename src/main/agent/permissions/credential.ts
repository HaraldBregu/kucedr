import os from 'node:os';
import path from 'node:path';
import { codexHome } from '../../shared/codex_home';
import { opencodeData } from '../../shared/opencode_data';
import { realPath } from '../../shared/real_path';

export function credentialRoots(): string[] {
	const home = os.homedir();
	return [
		...[
			['.npmrc'],
			['.pypirc'],
			['.git-credentials'],
			['.pgpass'],
			['.cargo', 'credentials'],
			['.cargo', 'credentials.toml'],
			['.config', 'gcloud'],
			['.azure'],
			['.bash_history'],
			['.zsh_history'],
			['.zhistory'],
			['.zsh_sessions'],
			['.local', 'share', 'fish', 'fish_history'],
			['.python_history'],
			['.node_repl_history'],
			['.psql_history'],
			['.mysql_history'],
			['.supabase'],
			['.vault-token'],
			['.kaggle'],
			['.huggingface'],
			['.cache', 'huggingface', 'token'],
			['.gem', 'credentials'],
			['.yarnrc.yml'],
			['.terraform.d', 'credentials.tfrc.json'],
			['.claude', '.credentials.json'],
			['.fly'],
			['.netlify'],
			['.wrangler'],
			['.ngrok2'],
			...['rclone', 'hub', 'configstore', 'github-copilot', 'stripe', 'doctl', 'ngrok', 'op'].map((name) => ['.config', name]),
		].map((segments) => path.join(home, ...segments)),
		path.join(codexHome(), 'auth.json'),
		path.join(opencodeData(), 'auth.json'),
		...(process.env.APPDATA
			? [
					path.join(process.env.APPDATA, 'gcloud'),
					path.join(process.env.APPDATA, 'postgresql', 'pgpass.conf'),
					path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'PowerShell', 'PSReadLine'),
				]
			: []),
	].map(realPath);
}
