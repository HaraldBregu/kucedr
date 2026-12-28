export function isChatPath(pathname: string): boolean {
	return pathname === '/home' || pathname.startsWith('/channels/');
}
