import { existsSync } from 'node:fs';
import { credentialRoots } from '../permissions/credential';

export function sandboxCredentials(): string[] {
	return credentialRoots().filter((root) => process.platform !== 'win32' || existsSync(root));
}
