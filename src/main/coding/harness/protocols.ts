import type { CodingHarness, HarnessOptions } from './types';
import { AppServerHarness } from './app_server';
import { SdkHarness } from './sdk';

export const HARNESS_PROTOCOLS: Readonly<
	Record<string, (options: HarnessOptions) => CodingHarness>
> = {
	'app-server': (options) => new AppServerHarness(options),
	sdk: (options) => new SdkHarness(options),
};
