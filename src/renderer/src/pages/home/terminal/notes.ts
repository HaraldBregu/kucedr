import type { TFunction } from 'i18next';
import { failed } from './failed';
import { time } from './time';
import type { Block } from './track';

// How a command ended, when it failed, and how long it took, from a second on.
export function notes(block: Block, t: TFunction): string {
	const { code, took = 0 } = block;
	return [failed(block) && t('terminal.exitCode', { code, defaultValue: 'exit {{code}}' }), took >= 1000 && time(took)].filter(Boolean).join(' · ');
}
