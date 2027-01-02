import { readFileBounded } from '../../files/read';
import { readLines } from '../../files/lines';
import { decodeUtf8 } from '../../files/text';
import { authorizeFilePath } from '../../files/authorize';
import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { tool } from '../tool';
import { PATH_DESCRIPTION } from './fields';
import { MAX_BYTES, MAX_LINES, MAX_READ_BYTES } from './limit';
import { head } from './head';

export const readTool = tool({
	id: 'read',
	category: 'core',
	name: 'Read file',
	description:
		`Read one UTF-8 text file. Use it before editing to see the current contents. One call returns at most ${MAX_LINES} lines or ${MAX_BYTES / 1024} KB, whichever comes first; a notice then gives the offset to continue from. Pass offset and limit to read a slice instead of running bash.`,
	readOnly: true,
	inputSchema: z.object({
		path: z.string().min(1).describe(PATH_DESCRIPTION),
		offset: z.number().int().min(1).optional().describe('First line to read, 1-based.'),
		limit: z.number().int().min(1).optional().describe('Maximum number of lines to read.'),
	}),
	access: ({ path: filePath }) => ({ read: [resolveUserPath(filePath, currentWorkspace().files)] }),
	execute: async ({ path: filePath, offset, limit }, signal) => {
		const resolved = authorizeFilePath(filePath);
		const whole = offset === undefined && limit === undefined;
		const text = whole
			? decodeUtf8(await readFileBounded(resolved, MAX_READ_BYTES, signal), resolved)
			: await readLines(resolved, (offset ?? 1) - 1, Math.min(limit ?? MAX_LINES + 1, MAX_LINES + 1), MAX_READ_BYTES, signal);
		const shown = head(text);
		if (!shown.cut) return text;
		const first = offset ?? 1;
		if (shown.lines === 0)
			return `[Line ${first} is larger than ${MAX_BYTES / 1024} KB and was not returned. Use bash to read part of it.]`;
		return `${shown.content}\n\n[Showing lines ${first}-${first + shown.lines - 1}${whole ? ` of ${shown.total}` : ''}. Use offset=${first + shown.lines} to continue.]`;
	},
});
