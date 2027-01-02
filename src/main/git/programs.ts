import { phrase } from '../phrase';
import { gitKeys } from './keys';

const PROGRAMS =
	'^(core\\.(sshcommand|gitproxy|askpass|alternaterefscommand)|credential\\.(.*\\.)?helper|gpg\\..*(program|command)|remote\\..*\\.(uploadpack|receivepack|vcs)|lfs\\.(customtransfer|extension|standalonetransferagent).*)$';

// Refuses when the repository itself names a program that git would start to reach a remote or to sign.
export async function checkPrograms(root: string): Promise<void> {
	const found = (await gitKeys(root, PROGRAMS)).find(({ own }) => own);
	if (found) throw new Error(phrase('gitPrograms', { setting: found.key }));
}
