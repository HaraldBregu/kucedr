import type { Tool } from '../../types';

export function named(ids: readonly string[], { id, policy }: Pick<Tool, 'id' | 'policy'>): boolean {
	return ids.includes(id) || (policy?.kind === 'mcp' && ids.includes(`mcp__${policy.serverId}__${policy.toolName}`));
}
