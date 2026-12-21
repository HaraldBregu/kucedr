import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { AgentToolUse } from '../../../shared/agent_tools';
import { unsealLine } from '../../vault/unseal_line';
import { settingsLocation } from '../../shared/settings_location';

export const usesFile = (): string =>
	path.join(settingsLocation(), 'permission-uses.jsonl');

export function readUses(limit = 100): AgentToolUse[] {
	let content: string;
	try {
		content = readFileSync(usesFile(), 'utf8');
	} catch {
		return [];
	}
	return content
		.split('\n')
		.filter(Boolean)
		.slice(-limit)
		.reverse()
		.flatMap((line) => {
			try {
				return [JSON.parse(unsealLine(line)) as AgentToolUse];
			} catch {
				return [];
			}
		});
}
