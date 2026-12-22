import { decoded } from './decoded';

// The path on this computer that the path of a file link names, which has a slash before a Windows drive.
export function local(pathname: string): string {
	return decoded(pathname).replace(/^\/(?=[A-Za-z]:)/, '');
}
