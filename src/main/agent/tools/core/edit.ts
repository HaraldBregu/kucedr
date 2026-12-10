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
			'Change one UTF-8 text file by replacing one exact text match, or undo and redo file changes. action replace (the default) needs path, oldText and newText; oldText must appear exactly once, so include enough surrounding text. action undo reverts the most recent write, edit or patch of this session; action redo reapplies the most recently undone one. Both refuse when a file changed since.',
		inputSchema: z.object({
			action: z.enum(['replace', 'undo', 'redo']).optional().describe('Defaults to replace.'),
			path: z.string().min(1).optional().describe(`replace: ${PATH_DESCRIPTION}`),
			oldText: z.string().min(1).optional().describe('replace: exact text to replace.'),
			newText: z.string().optional().describe('replace: replacement text.'),
		}),
		access: ({ action, path: filePath }) =>
			action === 'undo' || action === 'redo'
				? { write: history ? fileHistoryTargets(history, action) : [] }
				: { write: filePath ? [resolveUserPath(filePath, currentWorkspace().files)] : [] },
		execute: async ({ action, path: filePath, oldText, newText }, signal) => {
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
			if (!filePath || oldText === undefined || newText === undefined)
				throw new Error('edit needs path, oldText and newText.');
			const resolved = authorizeFilePath(filePath);
			const original = decodeUtf8(await readFileBounded(resolved, MAX_READ_BYTES, signal), resolved);
			const eol = lineEnding(original);
			const [content, search, replacement] = [original, oldText, newText].map((text) =>
				eol === '\r\n' ? text.replaceAll('\r\n', '\n') : text
			);
			const firstIndex = content.indexOf(search);
			if (firstIndex === -1) {
				throw new Error('edit oldText was not found.');
			}
			if (content.indexOf(search, firstIndex + search.length) !== -1) {
				throw new Error('edit oldText matched multiple locations.');
			}

			const edited = content.slice(0, firstIndex) + replacement + content.slice(firstIndex + search.length);
			await writeAuthorizedFile(resolved, eol === '\r\n' ? edited.replaceAll('\n', '\r\n') : edited, signal);
			return { path: resolved };
		},
	});
}
