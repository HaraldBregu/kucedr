import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { codexHome } from '../shared/codex_home';
import { opencodeData } from '../shared/opencode_data';
import { CODER_SHARED, secretStores } from '../shared/secret_stores';
import { userDataLocation } from '../shared/user_data_location';

// Where Kucedr keeps keys, tokens and sign-ins: its stores, the bot tokens and every other
// harness's home. The harness's own home stays open, since its skills are mounted there.
export function stores(own: string): string[] {
	const data = userDataLocation();
	const coder = path.join(data, 'coder');
	return [
		...secretStores(),
		...(existsSync(coder) ? readdirSync(coder) : [])
			.filter((name) => !CODER_SHARED.includes(name) && name !== 'credentials.json')
			.map((name) => path.join(coder, name))
			.filter((folder) => folder !== own),
		path.join(opencodeData(), 'auth.json'),
		path.join(codexHome(), 'auth.json'),
	];
}
