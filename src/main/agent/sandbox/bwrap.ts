import { existsSync } from 'node:fs';
import path from 'node:path';
import { resourceRoot } from '../../shared/resource_root';

export function bwrap(): string | undefined {
	return existsSync('/etc/apparmor.d/kucedr-desktop')
		? path.join(resourceRoot(), 'resources/bwrap')
		: undefined;
}
