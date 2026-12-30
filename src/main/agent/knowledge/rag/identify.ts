import { createHash } from 'node:crypto';
import path from 'node:path';

export function identifyRagSource(source: string, file: string): string {
	return createHash('sha256').update(path.resolve(source)).update('\0').update(file).digest('hex');
}
