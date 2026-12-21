import path from 'node:path';
import { realPath } from '../../shared/real_path';

export function isDirect(target: string): boolean {
	const fold = (value: string): string =>
		process.platform === 'darwin' || process.platform === 'win32' ? value.toLowerCase() : value;
	return fold(realPath(target)) === fold(path.resolve(target));
}
