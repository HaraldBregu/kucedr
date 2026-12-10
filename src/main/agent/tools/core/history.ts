import { z } from 'zod';
import { authorizeFilePath } from '../../files/authorize';
import { fileHistoryTargets } from '../../history/targets';
import { validateFilePath } from '../../files/validate';
import { undoFileOperation } from '../../history/undo';
import { redoFileOperation } from '../../history/redo';
import type { FileHistory } from '../../history/types';
import { tool } from '../tool';

export function historyTool(history: FileHistory) {
	return tool({
		id: 'history',
		category: 'core',
		name: 'File history',
		description:
			'action undo reverts the most recent write, edit or patch operation in this session; action redo reapplies the most recently undone one. Both refuse if a file changed afterward.',
		inputSchema: z.object({ action: z.enum(['undo', 'redo']) }),
		access: ({ action }) => ({ write: fileHistoryTargets(history, action) }),
		execute: ({ action }) => {
			for (const target of fileHistoryTargets(history, action))
				validateFilePath(authorizeFilePath(target), true);
			const operation = action === 'undo' ? undoFileOperation(history) : redoFileOperation(history);
			return {
				operationId: operation.id,
				toolName: operation.toolName,
				restored: (action === 'undo' ? operation.before : operation.after).map((file) => file.path),
			};
		},
	});
}
