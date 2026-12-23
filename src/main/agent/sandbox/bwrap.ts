import path from 'node:path';
import { resourceRoot } from '../../shared/resource_root';

export function bwrap(): string {
	return path.join(resourceRoot(), 'resources/bwrap');
}
