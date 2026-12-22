import type { Message } from '../types';
import { fromStored } from './session_from_stored';
import { isMessage } from './session_is_message';
import { isRecord } from './session_is_record';

export function parseMessages(content: string): Message[] | undefined {
	try {
		const raw = JSON.parse(content) as unknown;
		if (Array.isArray(raw)) return raw.filter(isMessage).flatMap(fromStored);
		if (isRecord(raw) && Array.isArray(raw.content)) return raw.content.filter(isMessage).flatMap(fromStored);
		return undefined;
	} catch {
		return undefined;
	}
}
