import type { CodingHarness, HarnessOptions } from './types';
import { SdkHarness } from './sdk';

export const HARNESS_PROTOCOLS: Readonly<
	Record<string, (options: HarnessOptions) => CodingHarness>
> = {
	sdk: (options) => new SdkHarness(options),
};
