import { commandVersion } from './command';

export async function checkOpencode(searched?: string): Promise<void> {
	const version = await commandVersion('opencode', searched);
	if (version && Number.parseInt(version, 10) > 1)
		throw new Error(`Kucedr needs OpenCode 1, and OpenCode ${version} is installed. Put version 1 in its place, such as the npm package opencode-ai@1, then try again.`);
}
