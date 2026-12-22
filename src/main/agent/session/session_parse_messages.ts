import type { Message } from '../types';
import { isMessage } from './session_is_message';
import { isRecord } from './session_is_record';
import { isRunContext } from './session_is_run_context';

const kept = (value: unknown): value is Message => isMessage(value) && !isRunContext(value);

export function parseMessages(content: string): Message[] | undefined {
	try {
		const raw = JSON.parse(content) as unknown;
		if (Array.isArray(raw)) return raw.filter(kept);
		if (isRecord(raw) && Array.isArray(raw.content)) return raw.content.filter(kept);
		return undefined;
	} catch {
		return undefined;
	}
}
