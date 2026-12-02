export function isUnauthorized(error: unknown): boolean {
	const status = (error as { httpResponse?: { status?: number } }).httpResponse?.status;
	return status === 401 || status === 403;
}
