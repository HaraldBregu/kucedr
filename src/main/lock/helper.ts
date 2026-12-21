import path from 'node:path';
import { resourceRoot } from '../shared/resource_root';

export function ownerHelper(): string {
	return path.join(resourceRoot(), 'resources/bin/owner');
}
