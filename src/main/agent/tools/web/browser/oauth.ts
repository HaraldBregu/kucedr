const PROVIDERS = new Set([
	'accounts.google.com',
	'appleid.apple.com',
	'login.microsoftonline.com',
	'login.live.com',
	'github.com',
	'www.facebook.com',
]);

export function oauth(host: string): boolean {
	return PROVIDERS.has(host.toLowerCase());
}
