import { commandVersion } from '../command';

export async function supportedOpencode(searched?: string): Promise<void> {
	const version = await commandVersion('opencode', searched);
	if (version && Number.parseInt(version, 10) >= 2) throw new Error(`Kucedr works with OpenCode 1.x; version ${version} is installed.`);
}
