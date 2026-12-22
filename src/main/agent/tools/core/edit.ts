import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { tool } from '../tool';
import { writeAuthorizedFile } from '../../files/write';
import { readFileBounded } from '../../files/read';
import { authorizeFilePath } from '../../files/authorize';
import { validateFilePath } from '../../files/validate';
import { decodeUtf8 } from '../../files/text';
import { lineEnding } from '../../files/eol';
import { fileHistoryTargets } from '../../history/targets';
import { undoFileOperation } from '../../history/undo';
import { redoFileOperation } from '../../history/redo';
import type { FileHistory } from '../../history/types';
import { PATH_DESCRIPTION } from './fields';
import { MAX_READ_BYTES } from './limit';

export function editTool(history?: FileHistory) {
	return tool({
		id: 'edit',
		category: 'core',
		name: 'Edit file',
		description:
			'Change one UTF-8 text file by replacing exact text, or undo and redo file changes. action replace (the default) needs path and edits, one or more replacements made in one call; oldText and newText alone make a single one. Every oldText is matched against the file as it is before the call and must appear exactly once, so include enough surrounding text; replacements must not overlap, so merge changes to nearby lines into one. action undo reverts the most recent write, edit or patch of this session; action redo reapplies the most recently undone one. Both refuse when a file changed since.',
		inputSchema: z.object({
			action: z.enum(['replace', 'undo', 'redo']).optional().describe('Defaults to replace.'),
			path: z.string().min(1).optional().describe(`replace: ${PATH_DESCRIPTION}`),
			oldText: z.string().min(1).optional().describe('replace: exact text to replace.'),
			newText: z.string().optional().describe('replace: replacement text.'),
			edits: z
				.array(z.object({ oldText: z.string().min(1), newText: z.string() }))
				.min(1)
				.optional()
				.describe('replace: several replacements in this file, each with oldText and newText.'),
		}),
		access: ({ action, path: filePath }) =>
			action === 'undo' || action === 'redo'
				? { write: history ? fileHistoryTargets(history, action) : [] }
				: { write: filePath ? [resolveUserPath(filePath, currentWorkspace().files)] : [] },
		execute: async ({ action, path: filePath, oldText, newText, edits }, signal) => {
			if (action === 'undo' || action === 'redo') {
				if (!history) throw new Error(`${action} is not available here.`);
				for (const target of fileHistoryTargets(history, action))
					validateFilePath(authorizeFilePath(target), true);
				const operation = action === 'undo' ? undoFileOperation(history) : redoFileOperation(history);
				return {
					operationId: operation.id,
					toolName: operation.toolName,
					restored: (action === 'undo' ? operation.before : operation.after).map((file) => file.path),
				};
			}
			const list = edits ?? (oldText !== undefined && newText !== undefined ? [{ oldText, newText }] : undefined);
			if (!filePath || !list) throw new Error('edit needs path and edits, or path, oldText and newText.');
			const resolved = authorizeFilePath(filePath);
			const original = decodeUtf8(await readFileBounded(resolved, MAX_READ_BYTES, signal), resolved);
			const eol = lineEnding(original);
			const plain = (text: string): string => (eol === '\r\n' ? text.replaceAll('\r\n', '\n') : text);
			const content = plain(original);
			const found = list
				.map((edit, index) => {
					const search = plain(edit.oldText);
					const name = list.length === 1 ? 'oldText' : `edits[${index}].oldText`;
					const matches = content.split(search).length - 1;
					if (matches === 0) throw new Error(`edit ${name} was not found in ${resolved}. It must match the file exactly, spaces and line breaks included.`);
					if (matches > 1)
						throw new Error(`edit ${name} matched ${matches} places in ${resolved}. It must match once: add surrounding text.`);
					return { name, start: content.indexOf(search), length: search.length, text: plain(edit.newText) };
				})
				.sort((a, b) => a.start - b.start);
			let edited = content;
			for (let index = found.length - 1; index >= 0; index--) {
				const { name, start, length, text } = found[index];
				const next = found[index + 1];
				if (next && start + length > next.start)
					throw new Error(`edit ${name} and ${next.name} overlap. Merge them into one replacement.`);
				edited = edited.slice(0, start) + text + edited.slice(start + length);
			}
			await writeAuthorizedFile(resolved, eol === '\r\n' ? edited.replaceAll('\n', '\r\n') : edited, signal);
			return { path: resolved };
		},
	});
}
