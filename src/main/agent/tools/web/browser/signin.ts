export function signin(url: string): boolean {
	return URL.canParse(url) && new URL(url).hostname === 'accounts.google.com';
}
