import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { TELEMETRY_OPT_OUTS } from '../agent/execution/optouts';
import { installed } from './agents/installed';

// searched: the PATH it runs with, when that is not this process's own.
export async function commandVersion(name: string, searched?: string): Promise<string | undefined> {
	try {
		const { stdout } = await promisify(execFile)(installed(name, searched), ['--version'], {
			timeout: 5000,
			env: { ...process.env, ...(searched ? { PATH: searched } : {}), ...TELEMETRY_OPT_OUTS },
		});
		return /\d+\.\d+\.\d+[\w.-]*/.exec(stdout)?.[0];
	} catch {
		return undefined;
	}
}
