import type { CodingSettings } from '../../shared/coding_types';
import { codingHarnesses } from './harnesses';
import { phrase } from '../phrase';

export function codingDefaults(runtime?: string): CodingSettings {
	const harnesses = codingHarnesses();
	const selected =
		harnesses.find((item) => item.info.id === runtime) ??
		harnesses.find((item) => item.default) ??
		harnesses[0];
	if (!selected) throw new Error(phrase('codingNone'));
	return {
		runtime: selected.info.id,
		providerId: selected.info.provider.id,
		modelId: '',
		thinkingLevel: 'medium',
		toolMode: 'read-only',
	};
}
