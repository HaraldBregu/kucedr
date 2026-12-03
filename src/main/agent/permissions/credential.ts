import os from 'node:os';
import path from 'node:path';
import { realPath } from '../../shared/real_path';

export function credentialRoots(): string[] {
	const home = os.homedir();
	return [
		...[['.npmrc'], ['.pypirc'], ['.git-credentials'], ['.config', 'gcloud'], ['.azure']].map(
			(segments) => path.join(home, ...segments)
		),
		...(process.env.APPDATA ? [path.join(process.env.APPDATA, 'gcloud')] : []),
	].map(realPath);
}
