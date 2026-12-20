import { LOCAL_FILE_URL } from '@shared/schemes';

export function libraryFileUrl(path: string): string {
	const normalized = path.replaceAll('\\', '/');
	const url = new URL(LOCAL_FILE_URL);
	url.pathname = normalized.startsWith('/') ? normalized : `/${normalized}`;
	return url.toString();
}
