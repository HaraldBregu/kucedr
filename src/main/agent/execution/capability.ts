import type { AgentToolEffect } from '../../../shared/agent_types';
import { workspaceRoute } from '../../workspaces/route';
import { workspaceScope } from '../../workspaces/scope';
import { isAllowed } from '../../computer/allowed';
import { executionScope } from './scope';

export interface ToolCapability {
	readonly effects: readonly AgentToolEffect[];
	readonly approval?: boolean;
}

const READ = new Set([
	'case_captures',
	'read',
	'get_identity',
	'get_soul',
	'get_user',
	'list_tasks',
	'list_skills',
	'load_skill',
	'ask',
	'select_screen_source',
	'camera_recorder_status',
	'microphone_recorder_status',
	'screen_recorder_status',
	'load_script',
	'run_script',
]);
const WRITE = new Set(['write', 'edit', 'patch', 'undo', 'redo', 'complete_bootstrap']);
const PERSIST = new Set([
	'create_task',
	'update_task',
	'remember',
	'forget',
]);
const PROFILE = new Set(['update_identity', 'update_soul', 'update_user']);
const EXTERNAL = new Set(['search_web', 'fetch_web_page', 'query_knowledge']);
const RECORD = new Set(['camera_recorder', 'microphone_recorder', 'screen_recorder']);
const CONTROL = new Set([
	'camera_recorder_stop',
	'microphone_recorder_stop',
	'screen_recorder_stop',
]);
const PAID = new Set(['create_image', 'create_sound', 'create_video']);

export function builtinCapability(
	id: string,
	input: Record<string, unknown>
): ToolCapability | undefined {
	if (READ.has(id)) return { effects: ['read'] };
	if (WRITE.has(id)) return { effects: ['write'] };
	if (PERSIST.has(id)) return { effects: ['write', 'persistence'] };
	if (PROFILE.has(id)) return { effects: ['write', 'persistence'], approval: true };
	if (id === 'delete_task') return { effects: ['write', 'persistence'], approval: true };
	if (EXTERNAL.has(id)) return { effects: ['read', 'external'] };
	// Each sends case data to an outside service the case chose, so each call asks first.
	if (id === 'screen_entity' || id === 'scan_link') return { effects: ['external'], approval: true };
	// Text leaves the machine for someone else's agent, so every call asks first.
	if (id === 'send_message') return { effects: ['external'], approval: true };
	if (id === 'read_messages') return { effects: ['read'] };
	if (id === 'plan') return { effects: ['write'] };
	// Recording a step as approved stands for the user's consent, so the user confirms it.
	if (id === 'plan_step') return { effects: ['write'], approval: input.status === 'approved' };
	if (id === 'subagent') return { effects: ['execute'] };
	if (id === 'run_task_now') return { effects: ['execute'], approval: true };
	if (RECORD.has(id)) return { effects: ['sensor', 'write'], approval: true };
	if (CONTROL.has(id)) return { effects: ['sensor'] };
	if (PAID.has(id)) return { effects: ['paid', 'write'] };
	if (id === 'bash') return { effects: ['execute'] };
	if (id === 'agent')
		return {
			effects: ['agents', 'status', 'sessions'].includes(String(input.action)) ? ['read'] : ['execute'],
		};
	if (id === 'process')
		return {
			effects: ['list', 'log', 'poll'].includes(String(input.action)) ? ['read'] : ['execute'],
		};
	// Listing apps needs no approval; seeing the screen or taking the mouse and keyboard asks once per chat.
	if (id === 'use_computer') {
		if (input.action === 'list_apps') return { effects: ['read'] };
		return {
			effects: input.action === 'screenshot' || input.action === 'wait' ? ['sensor'] : ['sensor', 'execute'],
			approval: !isAllowed(executionScope.getStore()?.sessionId ?? ''),
		};
	}
	if (id === 'use_web_browser') {
		if (input.action === 'screenshot' || input.action === 'archive') return { effects: ['read', 'write'] };
		if (input.action === 'pdf') return { effects: ['external', 'write'] };
		if (input.action === 'act' && input.kind === 'evaluate') return { effects: ['execute'] };
		if (input.action === 'sign_in') return { effects: ['external'], approval: true };
		if (input.action === 'open' || input.action === 'start') {
			const route =
				(input.action === 'open' && input.route) || workspaceRoute(workspaceScope.getStore()?.id ?? '');
			if (route === 'tor') return { effects: ['external'], approval: true };
		}
		const passive = ['status', 'tabs', 'snapshot', 'console'].includes(
			String(input.action)
		);
		return { effects: passive ? ['read'] : ['external'] };
	}
	return undefined;
}
