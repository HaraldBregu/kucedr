import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gitEnv } from './env';
import { repositoryFilters } from './filters';

export async function git(folder: string, args: readonly string[], timeout = 10_000): Promise<string> {
	const env = gitEnv(await repositoryFilters(folder));
	try {
		return (await promisify(execFile)('git', ['-C', folder, ...args], { env, timeout, maxBuffer: 32 * 1024 * 1024, windowsHide: true })).stdout;
	} catch (error) {
		const said = (error as { stderr?: string }).stderr?.trim();
		throw said ? new Error(said.replace(/^(?:fatal|error): /, ''), { cause: error }) : error;
	}
}
