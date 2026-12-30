import { readFileSync } from 'node:fs';
import type { AgentToolUse } from '../../../shared/agent_tools';
import { writeFileAtomic } from '../../browser/write';
import { unsealLine } from '../../vault/unseal_line';
import { usesFile } from './uses';

export function pruneUses(cutoff: number): void {
	const file = usesFile();
	try {
		const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
		const kept = lines.filter((line) => {
			try {
				return Date.parse((JSON.parse(unsealLine(line)) as AgentToolUse).time) >= cutoff;
			} catch {
				return true;
			}
		});
		if (kept.length < lines.length)
			writeFileAtomic(file, kept.length ? `${kept.join('\n')}\n` : '');
	} catch {
		// ponytail: no use has been recorded yet.
	}
}
