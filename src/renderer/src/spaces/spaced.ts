import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { LOCAL_AGENT_URL } from '@shared/schemes';
import { active } from './active';

export function spaced(url: URL): URL {
	if (url.href.startsWith(LOCAL_AGENT_URL) && active.id !== DEFAULT_WORKSPACE)
		url.searchParams.set('workspace', active.id);
	return url;
}
