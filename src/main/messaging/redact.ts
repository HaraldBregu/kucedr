import { containsSecret } from '../agent/knowledge/secrets';

export function redact(text: string, hide: (text: string) => string): string {
	const masked = hide(text);
	if (containsSecret(masked)) throw new Error('The message still holds a credential, so it was not sent.');
	return masked;
}
