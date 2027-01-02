import path from 'node:path';
import { mcpLocalRoot } from '../../mcp/mcp_local_root';
import { realPath } from '../../shared/real_path';
import { userDataLocation } from '../../shared/user_data_location';

export function openServers(): string[] {
	const servers = realPath(mcpLocalRoot());
	return servers === path.join(realPath(userDataLocation()), 'mcp', 'servers') ? [servers] : [];
}
