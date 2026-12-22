import { defaultUrlTransform } from 'react-markdown';
import { LOCAL_RESOURCE_SCHEME } from '@shared/schemes';

export function workspaceMarkdownUrl(url: string, key: string): string {
	return key === 'src' && url.startsWith(`${LOCAL_RESOURCE_SCHEME}:`) ? url : defaultUrlTransform(url);
}
