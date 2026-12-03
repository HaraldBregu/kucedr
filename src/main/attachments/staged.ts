import path from 'node:path';
import { realPath } from '../shared/real_path';
import { attachmentsFolder } from './folder';

export function staged(filePath: string): boolean {
	const relative = path.relative(realPath(attachmentsFolder()), realPath(filePath));
	return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}
