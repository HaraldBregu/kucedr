import { existsSync } from 'node:fs';
import type { ScriptRun } from '../../shared/run_types';
import { aside } from '../browser/aside';
import { isVaultLocked } from '../vault/locked';
import { readSealed } from '../vault/read';
import { runFile } from './file';

let loaded: Map<string, ScriptRun> | undefined;

export function runRecords(): Map<string, ScriptRun> {
	if (loaded) return loaded;
	const records = new Map<string, ScriptRun>();
	const file = runFile('runs.json');
	try {
		if (existsSync(file))
			for (const run of JSON.parse(readSealed(file)) as ScriptRun[])
				records.set(run.id, run.state === 'running' ? { ...run, state: 'interrupted' } : run);
	} catch (error) {
		// Nothing is saved over it: without the vault key it is read again later, and a damaged one is set aside.
		if (isVaultLocked()) return records;
		console.warn('[Runs]', 'The run history could not be read and starts empty.', error);
		try {
			aside(file);
		} catch {
			return records;
		}
	}
	return (loaded = records);
}
