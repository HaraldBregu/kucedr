import type { CodingHarness, HarnessOptions } from './types';
import { AppServerHarness } from './app_server';
import { AcpHarness } from './acp';
import { SdkHarness } from './sdk';

export const HARNESS_PROTOCOLS: Readonly<
	Record<string, (options: HarnessOptions) => CodingHarness>
> = {
	'app-server': (options) => new AppServerHarness(options),
	acp: (options) => new AcpHarness(options),
	sdk: (options) => new SdkHarness(options),
};
