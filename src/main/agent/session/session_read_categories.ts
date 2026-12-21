import { existsSync } from 'node:fs';
import type { ChatCategories } from '../../../shared/agent_types';
import { readSealed } from '../../vault/read';
import { categoriesFile } from './session_categories_file';

export function readCategories(root: string, workspace: string): ChatCategories | null {
	const file = categoriesFile(root, workspace);
	if (!existsSync(file)) return null;
	try {
		const parsed = JSON.parse(readSealed(file)) as Partial<ChatCategories>;
		return {
			categories: Array.isArray(parsed.categories) ? parsed.categories : [],
			assignments: parsed.assignments && typeof parsed.assignments === 'object' ? parsed.assignments : {},
			collapsed: Array.isArray(parsed.collapsed) ? parsed.collapsed : [],
		};
	} catch {
		return null;
	}
}
