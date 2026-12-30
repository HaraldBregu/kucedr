import { isBroadTarget } from '../agent/permissions/broad';
import { repository } from '../coding/repository';

// The repository a folder lies in, but not one that spans the home folder or Kucedr's data.
export function gitRoot(folder: string): string | undefined {
	const root = repository(folder);
	return root && !isBroadTarget(root) ? root : undefined;
}
