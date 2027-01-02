import path from 'node:path';
import { SandboxManager, type SandboxRuntimeConfig } from '@anthropic-ai/sandbox-runtime';
import { realPath } from '../../shared/real_path';
import { egress } from './egress';

export async function start(config: SandboxRuntimeConfig): Promise<void> {
	try {
		await SandboxManager.initialize(config, egress);
	} catch (cause) {
		const { allowRead = [], allowWrite } = config.filesystem;
		const opened = (root: (typeof allowWrite)[number]): boolean =>
			!String(cause).includes(`grant '${path.toNamespacedPath(realPath(typeof root === 'string' ? root : root.path))}'`);
		if ([...allowRead, ...allowWrite].every(opened)) throw cause;
		const filesystem = { ...config.filesystem, allowRead: allowRead.filter(opened), allowWrite: allowWrite.filter(opened) };
		await SandboxManager.initialize({ ...config, filesystem }, egress);
	}
}
