import { existsSync } from 'node:fs';
import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { tool } from '../tool';
import { decodeUtf8 } from '../../files/text';
import { writeAuthorizedFile } from '../../files/write';
import { removeAuthorizedFile } from '../../files/remove';
import { readFileBounded } from '../../files/read';
import { authorizeFilePath } from '../../files/authorize';

import { parsePatch } from './patch/parse';
import { applyUpdateChunks } from './patch/update';
import { MAX_READ_BYTES } from './limit';

export const applyPatchTool = tool({
	id: 'patch',
	category: 'core',
	name: 'Apply patch',
	description:
		'Apply one patch across several files in the *** Begin Patch / *** End Patch format. Hunks are Add File, Delete File and Update File, with an optional Move to. Use it for coordinated changes to several files; use edit for one change in one file.',
	inputSchema: z.object({
		input: z.string().min(1).describe('Patch content using the *** Begin Patch/End Patch format.'),
	}),
	access: ({ input }) => {
		const hunks = parsePatch(input);
		const resolve = (target: string): string => resolveUserPath(target, currentWorkspace().files);
		return {
			read: hunks.flatMap((hunk) =>
				hunk.kind === 'update' && hunk.movePath ? [resolve(hunk.path)] : []
			),
			write: hunks.flatMap((hunk) =>
				[hunk.path, ...(hunk.kind === 'update' && hunk.movePath ? [hunk.movePath] : [])].map(resolve)
			),
		};
	},
	execute: async ({ input }, signal) => {
		const hunks = parsePatch(input);
		const added: string[] = [];
		const modified: string[] = [];
		const deleted: string[] = [];
		const files = new Map<string, string | null>();
		const exists = (target: string): boolean => (files.has(target) ? files.get(target) !== null : existsSync(target));

		for (const hunk of hunks) {
			const target = authorizeFilePath(hunk.path);
			if (hunk.kind === 'add') {
				files.set(target, hunk.contents);
				added.push(target);
			} else if (hunk.kind === 'delete') {
				if (!exists(target)) throw new Error(`File to delete does not exist: ${target}`);
				files.set(target, null);
				deleted.push(target);
			} else {
				if (!exists(target)) throw new Error(`File to update does not exist: ${target}`);
				const contents =
					files.get(target) ?? decodeUtf8(await readFileBounded(target, MAX_READ_BYTES, signal), target);
				const applied = applyUpdateChunks(target, contents, hunk.chunks);
				if (hunk.movePath) {
					const moveTarget = authorizeFilePath(hunk.movePath);
					if (moveTarget !== target) files.set(target, null);
					files.set(moveTarget, applied);
					modified.push(moveTarget);
				} else {
					files.set(target, applied);
					modified.push(target);
				}
			}
		}

		signal?.throwIfAborted();
		for (const [target, contents] of files) {
			if (contents !== null) await writeAuthorizedFile(target, contents, signal);
		}
		for (const [target, contents] of files) {
			if (contents === null && existsSync(target)) await removeAuthorizedFile(target, signal);
		}

		return {
			summary: [
				...added.map((f) => `A ${f}`),
				...modified.map((f) => `M ${f}`),
				...deleted.map((f) => `D ${f}`),
			].join('\n'),
		};
	},
});
