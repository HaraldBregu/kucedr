import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ChatCategories } from '../../../shared/agent_types';
import { readSealed } from '../../vault/read';

export function readCategories(root: string): ChatCategories | null {
	const file = path.join(root, 'categories.json');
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
