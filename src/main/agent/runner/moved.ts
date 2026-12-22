import { currentWorkspace } from '../../workspaces/current';
import { namedWorkspace } from '../../workspaces/named';
import type { ToolCall } from '../types';

export function movedWorkspace({ name, args, result }: ToolCall): boolean {
	if (name !== 'workspace' || args.action !== 'switch' || !result || result.isError) return false;
	return !currentWorkspace().case && !namedWorkspace(String(args.name))?.sealed;
}
