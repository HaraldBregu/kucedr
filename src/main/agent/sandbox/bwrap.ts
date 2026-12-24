import { existsSync } from 'node:fs';

const LAUNCHER = '/opt/Kucedr/resources/resources/bwrap';

export function bwrap(): string | undefined {
	return existsSync('/etc/apparmor.d/kucedr-desktop') && existsSync(LAUNCHER) ? LAUNCHER : undefined;
}
