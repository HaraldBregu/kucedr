import { existsSync } from 'node:fs';
import type { ScriptRun } from '../../shared/run_types';
import { readSealed } from '../vault/read';
import { runFile } from './file';

let loaded: Map<string, ScriptRun> | undefined;

export function runRecords(): Map<string, ScriptRun> {
	if (loaded) return loaded;
	loaded = new Map();
	const file = runFile('runs.json');
	if (!existsSync(file)) return loaded;
	try {
		for (const run of JSON.parse(readSealed(file)) as ScriptRun[])
			loaded.set(run.id, run.state === 'running' ? { ...run, state: 'interrupted' } : run);
	} catch (error) {
		console.warn('[Runs]', 'The run history could not be read and starts empty.', error);
	}
	return loaded;
}
