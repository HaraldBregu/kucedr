import { appendFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { AgentToolUse } from '../../../shared/agent_tools';
import { writeFileAtomic } from '../../browser/write';
import { sealLine } from '../../vault/seal_line';
import { usesFile } from './uses';

const MAX_BYTES = 1_000_000;
const KEPT = 1_000;

export function recordUse(use: AgentToolUse): void {
	const file = usesFile();
	try {
		mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES)
			writeFileAtomic(file, `${readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-KEPT).join('\n')}\n`);
		appendFileSync(file, `${sealLine(JSON.stringify(use))}\n`, { mode: 0o600 });
	} catch (error) {
		console.warn('[permissions] The use could not be recorded.', error);
	}
}
