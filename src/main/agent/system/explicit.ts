import { mainCall } from '../../../shared/main_call';
import type { Tool } from '../types';

export function requiresExplicitRequest(tool: Tool): boolean {
	return [
		'use_computer',
		'media',
		'memory',
		'task',
	].includes(mainCall(tool.id, {}).name);
}
