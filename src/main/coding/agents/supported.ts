import { commandVersion } from '../command';

export async function supportedOpencode(): Promise<void> {
	const version = await commandVersion('opencode');
	if (version && Number.parseInt(version, 10) >= 2) throw new Error(`Kucedr works with OpenCode 1.x; version ${version} is installed.`);
}
