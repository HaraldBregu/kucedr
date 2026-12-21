import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { TELEMETRY_OPT_OUTS } from '../agent/execution/optouts';
import { installed } from './agents/installed';

export async function commandVersion(name: string): Promise<string | undefined> {
	try {
		const { stdout } = await promisify(execFile)(installed(name), ['--version'], {
			timeout: 5000,
			env: { ...process.env, ...TELEMETRY_OPT_OUTS },
		});
		return /\d+\.\d+\.\d+[\w.-]*/.exec(stdout)?.[0];
	} catch {
		return undefined;
	}
}
