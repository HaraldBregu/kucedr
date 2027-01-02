import { realpathSync } from 'node:fs';
import path from 'node:path';
import { WORKSPACE_EXCLUDED_MAX } from '../../shared/workspaces_types';
import { phrase } from '../phrase';

export function exclusions(folder: string, given: readonly string[]): string[] {
	const inside = (target: string): string | undefined => {
		const relative = path.relative(folder, target);
		return relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
			? relative.split(path.sep).join('/')
			: undefined;
	};
	const real = (target: string): string | undefined => {
		try {
			return inside(realpathSync(target));
		} catch {
			return undefined;
		}
	};
	const entries = given.map((entry) => {
		const target = path.resolve(folder, entry);
		const relative = inside(target) ?? real(target);
		if (!relative) throw new Error(phrase('excludedOutside'));
		if (process.platform !== 'win32' && /[*?[\]]/.test(relative)) throw new Error(phrase('excludedPattern'));
		return relative;
	});
	const kept = [...new Set(entries)].filter((entry) => !entries.some((other) => entry.startsWith(`${other}/`))).sort();
	if (kept.length > WORKSPACE_EXCLUDED_MAX) throw new Error(phrase('excludedMany', { max: WORKSPACE_EXCLUDED_MAX }));
	return kept;
}
