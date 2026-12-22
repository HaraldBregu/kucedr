import { existsSync } from 'node:fs';
import { resolveUserPath } from '../../shared/user_path';
import { credentialRoots } from './credential';
import { isCredentialTarget } from './credential_target';
import { protectedRoots } from './protected';
import { isProtectedTarget } from './protected_target';
import { samePathOrWithin } from './same_path_or_within';

const TOKEN = /"([^"]+)"|'([^']+)'|[^\s"'`;|&<>()=]+/g;

export function namedCredentials(command: string, workdir: string): string[] {
	const named = [
		...new Set(
			[...command.matchAll(TOKEN)].map((match) =>
				resolveUserPath(match[1] ?? match[2] ?? match[0], workdir)
			)
		),
	].filter((target) => existsSync(target) && isCredentialTarget(target));
	if (named.length === 0) return named;
	const hidden = credentialRoots();
	const roots = protectedRoots();
	return named.filter(
		(target) => !isProtectedTarget(target, 'read', roots) && !hidden.some((root) => samePathOrWithin(target, root))
	);
}
