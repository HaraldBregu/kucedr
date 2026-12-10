import type { AgentToolEffect } from '../../../shared/agent_types';
import { workspaceRoute } from '../../workspaces/route';
import { workspaceScope } from '../../workspaces/scope';
import { isAllowed } from '../../computer/allowed';
import { executionScope } from './scope';

export interface ToolCapability {
	readonly effects: readonly AgentToolEffect[];
	readonly approval?: boolean;
}

const READ = new Set(['case_captures', 'read', 'ask']);
const WRITE = new Set(['write', 'edit', 'patch', 'history', 'complete_bootstrap', 'plan']);
const EXTERNAL = new Set(['search_web', 'fetch_web_page', 'query_knowledge']);
const PAID = new Set(['create_image', 'create_sound', 'create_video']);

// Tools with an action: the default (no action yet, as when a profile is filtered) is the heaviest one.
export function builtinCapability(
	id: string,
	input: Record<string, unknown>
): ToolCapability | undefined {
	const action = String(input.action);
	if (READ.has(id)) return { effects: ['read'] };
	if (WRITE.has(id)) {
		// Recording a step as approved stands for the user's consent, so the user confirms it.
		if (id === 'plan') return { effects: ['write'], approval: action === 'step' && input.status === 'approved' };
		return { effects: ['write'] };
	}
	if (id === 'memory') return { effects: ['write', 'persistence'] };
	if (id === 'profile')
		return input.content === undefined ? { effects: ['read'] } : { effects: ['write', 'persistence'], approval: true };
	if (id === 'task') {
		if (action === 'list') return { effects: ['read'] };
		if (action === 'run') return { effects: ['execute'], approval: true };
		return { effects: ['write', 'persistence'], approval: action === 'delete' };
	}
	if (id === 'skill' || id === 'script') return { effects: ['read'] };
	if (EXTERNAL.has(id)) return { effects: ['read', 'external'] };
	// Each sends case data to an outside service the case chose, so each call asks first.
	if (id === 'screen_entity' || id === 'scan_link') return { effects: ['external'], approval: true };
	// Text leaves the machine for someone else's agent, so every send asks first.
	if (id === 'messages') return action === 'read' ? { effects: ['read'] } : { effects: ['external'], approval: true };
	if (id === 'subagent') return { effects: ['execute'] };
	if (id === 'record') {
		if (action === 'status' || action === 'select_source') return { effects: ['read'] };
		if (action === 'stop') return { effects: ['sensor'] };
		return { effects: ['sensor', 'write'], approval: true };
	}
	if (PAID.has(id)) return { effects: ['paid', 'write'] };
	if (id === 'bash') return { effects: ['execute'] };
	if (id === 'agent')
		return {
			effects: ['agents', 'status', 'sessions'].includes(action) ? ['read'] : ['execute'],
		};
	if (id === 'process')
		return {
			effects: ['list', 'log', 'poll'].includes(action) ? ['read'] : ['execute'],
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
