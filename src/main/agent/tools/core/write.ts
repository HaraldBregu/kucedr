import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { tool } from '../tool';
import { writeAuthorizedFile } from '../../files/write';
import { authorizeFilePath } from '../../files/authorize';
import { PATH_DESCRIPTION } from './fields';

export const writeTool = tool({
	id: 'write',
	category: 'core',
	name: 'Write file',
	description:
		'Create or overwrite one UTF-8 text file with exact content. Parent directories are created as needed. Use edit for a small change to an existing file.',
	inputSchema: z.object({
		path: z.string().min(1).describe(PATH_DESCRIPTION),
		content: z.string().describe('UTF-8 text content to write.'),
	}),
	access: ({ path: filePath }) => ({ write: [resolveUserPath(filePath, currentWorkspace().files)] }),
	execute: async ({ path: filePath, content }, signal) => {
		const resolved = authorizeFilePath(filePath);
		await writeAuthorizedFile(resolved, content, signal);
		return { path: resolved };
	},
});
