import { LOCAL_AGENT_URL } from '@shared/schemes';
import { spaced } from '@/spaces/spaced';

export function workspaceResourceUrl(documentPath: string, src: string): string {
	const base = new URL(LOCAL_AGENT_URL);
	base.pathname = `/${documentPath.replaceAll('\\', '/')}`;
	return spaced(new URL(src, base)).toString();
}
