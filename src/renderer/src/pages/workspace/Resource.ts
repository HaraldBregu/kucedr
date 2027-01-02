import { LOCAL_AGENT_URL, LOCAL_FILE_URL } from '@shared/schemes';
import { spaced } from '@/spaces/spaced';

export function workspaceResourceUrl(documentPath: string, src: string): string {
	const base = new URL(LOCAL_AGENT_URL);
	base.pathname = `/${documentPath.replaceAll('\\', '/').replaceAll('%', '%25')}`;
	if (!URL.canParse(src, base)) return src;
	const url = new URL(src, base);
	return (url.protocol === 'file:' ? new URL(url.pathname, LOCAL_FILE_URL) : spaced(url)).toString();
}
