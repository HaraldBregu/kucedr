import { phrase } from '../phrase';

export function publicCloudError(error: unknown): Error {
	const record = typeof error === 'object' && error !== null ? error : {};
	const code = 'code' in record && typeof record.code === 'string' ? record.code : '';
	const messages: Record<string, string> = {
		'23503': phrase('cloudConversationGone'),
		'23505': phrase('cloudItemExists'),
		'42501': phrase('cloudItemDenied'),
		PGRST205: phrase('cloudUnavailable'),
		PGRST116: phrase('cloudItemMissing'),
	};
	const result = new Error(messages[code] ?? phrase('cloudRequestFailed'));
	result.name = 'CloudError';
	return result;
}
