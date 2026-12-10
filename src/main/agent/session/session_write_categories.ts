import { mkdirSync } from 'node:fs';
import type { ChatCategories } from '../../../shared/agent_types';
import { atomicWriteFile } from './session_atomic_write';
import { categoriesFile } from './session_categories_file';

export function writeCategories(root: string, workspace: string, value: ChatCategories): void {
	const text = (item: unknown): item is string => typeof item === 'string';
	const categories = value.categories.filter((item) => text(item?.id) && text(item?.name));
	const assignments = Object.fromEntries(
		Object.entries(value.assignments ?? {}).filter(([, id]) => text(id))
	);
	const collapsed = (value.collapsed ?? []).filter(text);
	mkdirSync(root, { recursive: true });
	atomicWriteFile(
		categoriesFile(root, workspace),
		`${JSON.stringify({ categories, assignments, collapsed }, null, '\t')}\n`
	);
}
