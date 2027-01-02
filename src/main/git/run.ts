import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gitEnv } from './env';
import { gitKeys } from './keys';

export async function git(folder: string, args: readonly string[], timeout = 10_000, online = false): Promise<string> {
	const env = gitEnv(await gitKeys(folder, '^(filter|hook)\\.'), online);
	try {
		return (await promisify(execFile)('git', ['-C', folder, ...args], { env, timeout, maxBuffer: 32 * 1024 * 1024, windowsHide: true })).stdout;
	} catch (error) {
		const { stderr, stdout } = error as { stderr?: string; stdout?: string };
		const said = stderr?.trim() || stdout?.trim();
		throw said ? new Error(said.replace(/^(?:fatal|error): /, ''), { cause: error }) : error;
	}
}
