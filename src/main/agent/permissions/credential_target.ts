import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { credentialRoots } from './credential';
import { samePathOrWithin } from './same_path_or_within';

const NAME = /^\.env|\.(pem|key|p12|pfx|ppk)$|^id_(rsa|dsa|ecdsa|ed25519)$/i;

export function isCredentialTarget(target: string): boolean {
	return (
		[target, realPath(target)].some((file) => NAME.test(path.basename(file))) ||
		credentialRoots().some((root) => samePathOrWithin(target, root))
	);
}
