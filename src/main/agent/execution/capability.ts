import type { AgentToolEffect } from '../../../shared/agent_types';
import { NETWORK_BOT_ID } from '../../../shared/messaging';
import { matchLogins } from '../../browser/passwords';
import { workspaceRoute } from '../../workspaces/route';
import { workspaceScope } from '../../workspaces/scope';
import { isAllowed } from '../../computer/allowed';
import { executionScope } from './scope';

export interface ToolCapability {
	readonly effects: readonly AgentToolEffect[];
	readonly approval?: boolean;
	// What the user is told with the call they approve, besides its input.
	readonly asks?: Readonly<Record<string, unknown>>;
}

const READ = new Set(['read', 'ask', 'caller', 'workspace']);
const WRITE = new Set(['write', 'edit', 'patch']);
const EXTERNAL = new Set(['search_web', 'fetch_web_page', 'knowledge']);
const PAID = new Set(['media']);

// Tools with an action: the default (no action yet, as when a profile is filtered) is the heaviest one.
export function builtinCapability(
	id: string,
	input: Record<string, unknown>
): ToolCapability | undefined {
	const action = String(input.action);
	if (READ.has(id)) return { effects: ['read'] };
	if (WRITE.has(id)) return { effects: ['write'] };
	if (id === 'memory') return { effects: action === 'search' ? ['read'] : ['write', 'persistence'] };
	if (id === 'profile') {
		if (action === 'read') return { effects: ['read'] };
		if (action === 'complete') return { effects: ['write'] };
		return { effects: ['write', 'persistence'], approval: true };
	}
	if (id === 'task') {
		if (action === 'list') return { effects: ['read'] };
		if (action === 'run') return { effects: ['execute'], approval: true };
		return { effects: ['write', 'persistence'], approval: action === 'delete' };
	}
	if (id === 'skill') return { effects: ['read'] };
	// An installed plugin brings its own code and providers, and removing one drops its settings, so each asks first.
	if (id === 'plugin_tool') {
		if (action === 'list') return { effects: ['read'] };
		if (action === 'catalog' || action === 'info') return { effects: ['read', 'external'] };
		if (action === 'uninstall') return { effects: ['write', 'persistence'], approval: true };
		return { effects: ['external', 'write', 'persistence'], approval: true };
	}
	if (EXTERNAL.has(id)) return { effects: ['read', 'external'] };
	// Each sends case data to an outside service the case chose, so each call asks first.
	if (id === 'subagent') return { effects: ['execute'] };
	if (id === 'application') {
		if (action === 'record_start') return { effects: ['sensor', 'write'], approval: true };
		if (action === 'record_stop') return { effects: ['sensor'] };
		return { effects: ['read'] };
	}
	if (id === 'setup') return { effects: action === 'show' ? ['read'] : ['write', 'persistence'] };
	if (id === 'bot') {
		// A made or changed bot runs on its own with its tools, so each change asks first.
		if (['create', 'update', 'delete', 'task'].includes(action)) return { effects: ['write', 'persistence'], approval: true };
		// Text that starts so is a command of the program itself in its terminal, which may run a shell or change what it asks for;
		// so may a key that picks, switches or repeats something there. Enter only sends the text before it, and these two stop it.
		if (action === 'type') {
			const free = ['Escape', 'Ctrl+C', ...(input.text ? ['Enter', 'Return'] : [])];
			const keys = Array.isArray(input.keys) ? input.keys : [];
			return { effects: ['execute'], approval: /^[\s\p{C}]*[!/]/u.test(String(input.text ?? '')) || keys.some((key) => !free.includes(key)) };
		}
		// A task for another user's bot (a registry id) leaves the machine, so the send asks first.
		if (action === 'send' && typeof input.name === 'string' && NETWORK_BOT_ID.test(input.name.trim()))
			return { effects: ['external'], approval: true };
		if (['send', 'run', 'stop'].includes(action)) return { effects: ['execute'] };
		return { effects: ['read'] };
	}
	if (PAID.has(id)) return { effects: ['paid', 'write'] };
	if (id === 'bash') return { effects: ['execute'] };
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
		if (input.action === 'sign_in') {
			const url = URL.canParse(String(input.url)) ? new URL(String(input.url)).origin : undefined;
			const login = url && !input.username ? matchLogins(url)[0] : undefined;
			return { effects: ['external'], approval: true, asks: { ...(url ? { url } : {}), ...(login ? { username: login.username } : {}) } };
		}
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
