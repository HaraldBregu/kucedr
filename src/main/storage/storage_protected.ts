import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';
import { realPath } from '../shared/real_path';
import { CODER_SHARED, secretStores } from '../shared/secret_stores';

export function isProtectedStoragePath(value: string): boolean {
	const resolved = realPath(value);
	const root = realPath(userDataLocation());
	// Coding harness homes hold sign-ins such as Codex's; only Kucedr's own coder files are kept.
	const inCoder = path.relative(path.join(root, 'coder'), resolved);
	const coder = path.isAbsolute(inCoder) ? '..' : inCoder.split(path.sep)[0];
	return (
		(coder !== '' && coder !== '..' && !CODER_SHARED.includes(coder)) ||
		[...secretStores(), path.join(userDataLocation(), 'storage')]
			.map(realPath)
			.some((folder) => resolved === folder || resolved.startsWith(`${folder}${path.sep}`))
	);
}
