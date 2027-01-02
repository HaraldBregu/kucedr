import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { DEFAULT_WORKSPACE, WORKSPACE_PRESETS, WORKSPACE_SHAPES, type WorkspaceShape } from '../../shared/workspaces_types';
import { workspacesFile } from './file';
import { readWorkspaces } from './read';
import { writeWorkspaces } from './write';
import { phrase } from '../phrase';

type Look = { image?: string; preset?: number; shape?: WorkspaceShape };

const look = z.object({
	image: z.string().optional().catch(undefined),
	preset: z.number().int().min(0).max(WORKSPACE_PRESETS - 1).optional().catch(undefined),
	shape: z.enum(WORKSPACE_SHAPES).optional().catch(undefined),
});

export function workspaceEntry(id: string): { record: Look; save: () => void } {
	if (id === DEFAULT_WORKSPACE) {
		const file = path.join(path.dirname(workspacesFile()), 'personal.json');
		let record: Look = {};
		try {
			record = look.parse(JSON.parse(readFileSync(file, 'utf8')));
		} catch {
			record = {};
		}
		return {
			record,
			save: () => {
				mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
				writeFileSync(`${file}.tmp`, `${JSON.stringify(record, null, '\t')}\n`, { mode: 0o600 });
				renameSync(`${file}.tmp`, file);
			},
		};
	}
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error(phrase('workspaceNotFound'));
	return { record, save: () => writeWorkspaces(records) };
}
