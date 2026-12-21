import { session, type CookiesSetDetails } from 'electron';
import { currentWorkspace } from '../workspaces/current';

// Sign-ins brought from another browser go into this workspace's direct tabs, the only ones that
// keep sign-ins. A cookie the pane refuses (for example one for a site it blocks) is skipped.
export async function addSignIns(cookies: readonly CookiesSetDetails[]): Promise<number> {
	const jar = session.fromPartition(currentWorkspace().partition).cookies;
	let added = 0;
	for (const cookie of cookies)
		await jar.set(cookie).then(
			() => (added += 1),
			() => undefined
		);
	await jar.flushStore();
	return added;
}
