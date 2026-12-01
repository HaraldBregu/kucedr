import type { installPlugin } from './install.js';
import type { launchKucedr } from './launch.js';
import type { verifyBundle } from './verify.js';

export interface CliDependencies {
	readonly install: typeof installPlugin;
	readonly launch: typeof launchKucedr;
	readonly tui: () => Promise<void>;
	readonly verify: typeof verifyBundle;
}

export interface InstallOptions {
	readonly dataDir?: string;
	readonly force?: boolean;
}

export interface InstallResult {
	readonly id: string;
	readonly name: string;
	readonly version: string;
	readonly destination: string;
	readonly restartRequired: true;
}
