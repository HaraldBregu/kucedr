import path from 'node:path';
import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { botMemory } from './memory';

export function botPages({ id, workspace }: Pick<Bot, 'id' | 'workspace'>): string {
	return path.join(botMemory(resolveWorkspace(workspace ?? DEFAULT_WORKSPACE), id).memory, 'pages');
}
