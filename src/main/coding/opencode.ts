import { commandVersion } from './command';
import { phrase } from '../phrase';

export async function checkOpencode(): Promise<void> {
	const version = await commandVersion('opencode');
	if (version && Number.parseInt(version, 10) > 1)
		throw new Error(phrase('openCodeVersion', { version }));
}
