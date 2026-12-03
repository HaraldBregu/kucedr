import type { SessionCategory } from './session_types';
import { DEFAULT_CATEGORY } from './session_types';

export function infoType(info: { type?: unknown } | null): SessionCategory {
	const type = info?.type;
	if (type === 'health') return 'task';
	return type === 'main' || type === 'task' || type === 'subagent' || type === 'voice'
		? type
		: DEFAULT_CATEGORY;
}
