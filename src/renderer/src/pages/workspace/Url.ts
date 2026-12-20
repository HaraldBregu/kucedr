import { defaultUrlTransform } from 'react-markdown';
import { LOCAL_FILE_URL } from '@shared/schemes';

export function workspaceMarkdownUrl(url: string, key: string): string {
	return key === 'src' && url.startsWith(LOCAL_FILE_URL) ? url : defaultUrlTransform(url);
}
