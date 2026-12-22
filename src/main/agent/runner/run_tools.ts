import type { Tool } from '../types';
import { getToolConfiguration } from '../agent_store';
import { resolvePermission } from '../permissions';
import { needsApproval } from '../permissions/approval';
import { EMPTY_PERMISSIONS } from '../permissions/permissions_types';
import { capabilityScope } from '../permissions/scope';
import type { AgentToolProfileId } from '../../../shared/agent_tools';

export function filterTools(
	tools: Tool[],
	allow?: readonly string[],
	deny: readonly string[] = []
): Tool[] {
	const allowed = allow ? new Set(allow) : undefined;
	const denied = new Set(deny);
	return tools.filter((tool) => (!allowed || allowed.has(tool.id)) && !denied.has(tool.id));
}

export function filterProfileTools(
	tools: Tool[],
	profileId: AgentToolProfileId,
	interactive = profileId !== 'tasks'
): Tool[] {
	return tools.filter((tool) => {
		const capability =
			typeof tool.capability === 'function' ? tool.capability({}) : tool.capability;
		return (
			resolvePermission({
				permissions: EMPTY_PERMISSIONS,
				setting: getToolConfiguration(
					profileId,
					tool.policy ?? { kind: 'builtin', id: tool.id },
					capabilityScope(capability)
				).permission,
				approval: needsApproval(tool, capability),
				interactive,
			}).mode !== 'deny'
		);
	});
}
