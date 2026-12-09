import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { ChatCategories } from '../../../shared/agent_types';
import { atomicWriteFile } from './session_atomic_write';

export function writeCategories(root: string, value: ChatCategories): void {
	const text = (item: unknown): item is string => typeof item === 'string';
	const categories = value.categories.filter((item) => text(item?.id) && text(item?.name));
	const assignments = Object.fromEntries(
		Object.entries(value.assignments ?? {}).filter(([, id]) => text(id))
	);
	const collapsed = (value.collapsed ?? []).filter(text);
	mkdirSync(root, { recursive: true });
	atomicWriteFile(
		path.join(root, 'categories.json'),
		`${JSON.stringify({ categories, assignments, collapsed }, null, '\t')}\n`
	);
}
