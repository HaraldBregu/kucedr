import { ASSIGNED_SECRET, TOKEN } from '../agent/knowledge/secrets';
import { storedSecrets } from '../shield/secrets';

const PRIVATE_KEY = /-----BEGIN ([A-Z ]*)PRIVATE KEY-----[\s\S]*?-----END \1PRIVATE KEY-----/g;
const ASSIGNED = new RegExp(ASSIGNED_SECRET.source, 'gi');
const TOKENS = new RegExp(TOKEN.source, 'g');

// The secret values in the text: stored keys and tokens, private keys, and values that look like
// keys or passwords.
export function find(text: string): string[] {
	const values = storedSecrets().filter((secret) => text.includes(secret));
	for (const match of text.matchAll(PRIVATE_KEY)) values.push(match[0]);
	// ponytail: an assigned value needs a digit, so words and code ("password: required",
	// "api_key = process.env.API_KEY") stay readable; a letters-only password is missed.
	for (const match of text.matchAll(ASSIGNED)) if (/\d/.test(match[1])) values.push(match[1]);
	for (const match of text.matchAll(TOKENS)) values.push(match[0]);
	return values;
}
