import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { ChatHarness } from '../../../shared/coding_types';
import type { ChatProgram } from '../../../shared/terminal';
import { atomicWriteFile } from './session_atomic_write';
import { infoFile } from './session_info_file';

// Writes a bot's terminal chat's info.json before its first message, so the chat is listed as the bot's at once and keeps
// the program it starts with. ensureSession never rewrites an existing info.json, so this one holds all it would write.
// task: the work handed to the bot, whose first line is the chat's title until its first turn names it, or for a shell its name.
// harness: the settings its program runs with, when whoever started it gave some.
export function startInfo(
	root: string,
	sessionId: string,
	start: { readonly workspace: string; readonly bot: string; readonly program: ChatProgram; readonly delegatedBy?: string; readonly task?: string; readonly harness?: ChatHarness }
): void {
	const filePath = infoFile(root, sessionId);
	if (existsSync(filePath)) return;
	mkdirSync(path.dirname(filePath), { recursive: true });
	const title = start.task?.trim().split('\n')[0]?.trim().replace(/\s+/g, ' ').slice(0, 60);
	atomicWriteFile(
		filePath,
		`${JSON.stringify(
			{
				type: 'main',
				workspace: start.workspace,
				bot: start.bot,
				...(start.delegatedBy ? { delegatedBy: start.delegatedBy } : {}),
				terminal: { program: start.program },
				...(start.harness ? { model: { providerId: '', modelId: '', harness: start.harness } } : {}),
				...(title ? { autoTitle: title } : {}),
			},
			null,
			'\t'
		)}\n`
	);
}
