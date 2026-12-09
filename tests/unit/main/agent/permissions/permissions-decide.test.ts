jest.mock('electron-store', () => {
	const fs = jest.requireActual('node:fs');
	const path = jest.requireActual('node:path');
	const Store = jest.requireActual('../../../../mocks/electron-store').default;
	return class extends Store {
		get store() {
			return super.store;
		}
		set store(value: Record<string, unknown>) {
			super.store = value;
			fs.mkdirSync(path.dirname(this.path), { recursive: true });
			fs.writeFileSync(this.path, JSON.stringify(value));
		}
	};
});

import { decide } from '../../../../../src/main/agent/permissions/decide';
import { narrow } from '../../../../../src/main/agent/permissions/narrow';
import { capabilityScope } from '../../../../../src/main/agent/permissions/scope';
import { readUses } from '../../../../../src/main/agent/permissions/uses';
import {
	getToolConfiguration,
	setToolProfileTool,
} from '../../../../../src/main/agent/agent_store';
import {
	listAgentProfileGrants,
	revokeAgentProfileGrants,
	setAgentProfileTool,
} from '../../../../../src/main/agent/agent_profiles';
import { runToolCall } from '../../../../../src/main/agent/runner/run_tool_call';
import { jsonTool } from '../../../../../src/main/agent/tools/tool';
import type { AgentToolEffect } from '../../../../../src/shared/agent_types';
import type { ToolCall } from '../../../../../src/main/agent/types';

const SCOPES = ['read', 'write', 'external', 'spend'] as const;
const NOW = Date.parse('2026-12-09T12:00:00.000Z');
const PAST = '2026-12-09T11:00:00.000Z';
const FUTURE = '2026-12-09T13:00:00.000Z';

describe('capabilityScope', () => {
	it.each([
		[['read'], 'read'],
		[['sensor'], 'read'],
		[['write'], 'write'],
		[['write', 'persistence'], 'write'],
		[['sensor', 'write'], 'write'],
		[['read', 'external'], 'external'],
		[['execute'], 'external'],
		[['external', 'write'], 'external'],
		[['paid', 'write'], 'spend'],
		[['external', 'paid'], 'spend'],
	] as const)('classifies %j as %s', (effects, scope) => {
		expect(capabilityScope({ effects })).toBe(scope);
	});

	it('gives a missing, empty or unknown declaration the strictest scope', () => {
		expect(capabilityScope(undefined)).toBe('spend');
		expect(capabilityScope({ effects: [] })).toBe('spend');
		expect(capabilityScope({ effects: ['read', 'teleport' as AgentToolEffect] })).toBe('spend');
	});
});

describe('decide', () => {
	it('keeps the chat and task defaults as they were', () => {
		for (const principal of ['chat', 'tasks'])
			for (const scope of SCOPES) expect(decide({ principal, scope })).toBe('allow');
	});

	it('lets voice read and makes it ask before anything else', () => {
		expect(decide({ principal: 'voice', scope: 'read' })).toBe('allow');
		for (const scope of ['write', 'external', 'spend'] as const)
			expect(decide({ principal: 'voice', scope })).toBe('ask');
	});

	it.each(['bot:watcher', 'constructor', '__proto__', ''])(
		'gives the unknown principal %j no more than an ask for reads',
		(principal) => {
			expect(decide({ principal, scope: 'read' })).toBe('ask');
			for (const scope of ['write', 'external', 'spend'] as const)
				expect(decide({ principal, scope })).toBe('deny');
		}
	);

	it('takes the stricter of the tool default and the principal default', () => {
		expect(decide({ principal: 'chat', scope: 'read', fallback: 'ask' })).toBe('ask');
		expect(decide({ principal: 'chat', scope: 'read', fallback: 'deny' })).toBe('deny');
		expect(decide({ principal: 'voice', scope: 'write', fallback: 'allow' })).toBe('ask');
		expect(decide({ principal: 'voice', scope: 'write', fallback: 'deny' })).toBe('deny');
		expect(decide({ principal: 'bot:watcher', scope: 'write', fallback: 'allow' })).toBe('deny');
	});

	it('lets a grant for the principal decide', () => {
		expect(decide({ principal: 'voice', scope: 'write', grant: { permission: 'allow' } })).toBe(
			'allow'
		);
		expect(decide({ principal: 'chat', scope: 'read', grant: { permission: 'deny' } })).toBe('deny');
		expect(
			decide({ principal: 'chat', scope: 'read', grant: { permission: 'allow' }, fallback: 'ask' })
		).toBe('allow');
	});

	it('honours a timed grant only until it expires', () => {
		const timed = (expiresAt: string) => ({ permission: 'allow' as const, expiresAt });
		expect(decide({ principal: 'voice', scope: 'write', grant: timed(FUTURE), now: NOW })).toBe(
			'allow'
		);
		expect(decide({ principal: 'voice', scope: 'write', grant: timed(PAST), now: NOW })).toBe('ask');
		expect(
			decide({ principal: 'voice', scope: 'write', grant: timed('not a date'), now: NOW })
		).toBe('ask');
		expect(
			decide({ principal: 'chat', scope: 'spend', grant: timed(PAST), fallback: 'ask', now: NOW })
		).toBe('ask');
		expect(decide({ principal: 'bot:watcher', scope: 'write', grant: timed(PAST), now: NOW })).toBe(
			'deny'
		);
	});

	it('never lets a restriction expire', () => {
		for (const permission of ['ask', 'deny'] as const)
			expect(
				decide({ principal: 'chat', scope: 'read', grant: { permission, expiresAt: PAST }, now: NOW })
			).toBe(permission);
	});
});

describe('narrow', () => {
	it('gives a child only what its parent holds', () => {
		expect(narrow(['read', 'write', 'bash'], ['write', 'create_image', 'read'])).toEqual([
			'write',
			'read',
		]);
		expect(narrow(['read'], ['read', 'read'])).toEqual(['read']);
	});

	it('gives nothing when either side is missing', () => {
		expect(narrow(undefined, ['read'])).toEqual([]);
		expect(narrow(['read'], undefined)).toEqual([]);
		expect(narrow([], ['read'])).toEqual([]);
	});

	it('cannot widen again further down', () => {
		const parent = ['read', 'write', 'bash'];
		const child = narrow(parent, ['read']);
		expect(narrow(child, parent)).toEqual(['read']);
	});
});

describe('agent grants', () => {
	const tool = (id: string, effects: AgentToolEffect[]) =>
		jsonTool({
			id,
			name: id,
			description: id,
			capability: { effects },
			schema: { type: 'object' },
			execute: () => 'done',
		});
	const run = async (
		id: string,
		effects: AgentToolEffect[],
		security: Parameters<typeof runToolCall>[4]
	) => {
		const call: ToolCall = { id: `call-${id}`, name: id, args: {} };
		const controller = new AbortController();
		const types: string[] = [];
		try {
			for await (const event of runToolCall(tool(id, effects), call, controller.signal, undefined, security)) {
				types.push(event.type);
				if (event.type === 'tool_permission_request') controller.abort(new Error('stop'));
			}
		} catch {
			return { types, call };
		}
		return { types, call };
	};

	afterEach(() => {
		for (const profile of ['chat', 'voice', 'tasks'] as const) revokeAgentProfileGrants(profile);
	});

	it('asks in voice before a write and not before a read', async () => {
		const read = await run('fetch_notes', ['read'], { runId: 'v1', windowId: 1, toolProfile: 'voice' });
		const write = await run('save_notes', ['write'], { runId: 'v2', windowId: 1, toolProfile: 'voice' });
		expect(read.types).not.toContain('tool_permission_request');
		expect(read.call.result).toMatchObject({ content: 'done' });
		expect(write.types).toContain('tool_permission_request');
	});

	it('denies the same write in voice when nobody can answer', async () => {
		const { types, call } = await run('save_notes', ['write'], { runId: 'v3', toolProfile: 'voice' });
		expect(types).not.toContain('tool_permission_request');
		expect(call.result?.content).toContain('permission denied');
	});

	it('leaves chat writes without a card', async () => {
		const { types, call } = await run('save_notes', ['write'], {
			runId: 'c1',
			windowId: 1,
			toolProfile: 'chat',
		});
		expect(types).not.toContain('tool_permission_request');
		expect(call.result).toMatchObject({ content: 'done' });
	});

	it('follows a voice grant until it expires and lists it meanwhile', () => {
		const reference = { kind: 'builtin' as const, id: 'write' };
		setToolProfileTool('voice', reference, {
			permission: 'allow',
			expiresAt: new Date(Date.now() + 60_000).toISOString(),
		});
		expect(getToolConfiguration('voice', reference, 'write').permission).toBe('allow');
		expect(listAgentProfileGrants('voice')).toEqual([
			{ tool: reference, expiresAt: expect.any(String) },
		]);
		expect(getToolConfiguration('chat', reference, 'write').permission).toBe('allow');

		setAgentProfileTool('voice', reference, { permission: 'allow', expiresAt: PAST });
		expect(getToolConfiguration('voice', reference, 'write').permission).toBe('ask');
		expect(listAgentProfileGrants('voice')).toEqual([]);
	});

	it('revokes every grant of one agent and keeps its restrictions', () => {
		setToolProfileTool('voice', { kind: 'builtin', id: 'write' }, { permission: 'allow' });
		setToolProfileTool('voice', { kind: 'builtin', id: 'bash' }, { permission: 'deny' });
		setToolProfileTool('voice', { kind: 'mcp', serverId: 'mail', toolName: 'send' }, { permission: 'allow' });
		setToolProfileTool('chat', { kind: 'mcp', serverId: 'mail', toolName: 'send' }, { permission: 'allow' });

		revokeAgentProfileGrants('voice');

		expect(listAgentProfileGrants('voice')).toEqual([]);
		expect(getToolConfiguration('voice', { kind: 'builtin', id: 'write' }, 'write').permission).toBe('ask');
		expect(getToolConfiguration('voice', { kind: 'builtin', id: 'bash' }, 'external').permission).toBe('deny');
		expect(listAgentProfileGrants('chat')).toEqual([
			{ tool: { kind: 'mcp', serverId: 'mail', toolName: 'send' } },
		]);
	});

	it('does not read a grant out of an inherited property', () => {
		setToolProfileTool('voice', { kind: 'mcp', serverId: 'mail', toolName: 'list' }, { permission: 'allow' });
		expect(
			getToolConfiguration('voice', { kind: 'mcp', serverId: 'mail', toolName: 'constructor' }, 'external')
				.permission
		).toBe('ask');
	});

	it('records who used what, on which resource, and the decision', async () => {
		await run('save_notes', ['write'], { runId: 'a1', toolProfile: 'voice' });
		await run('fetch_notes', ['read'], { runId: 'a2', windowId: 1, toolProfile: 'chat', child: true });
		expect(readUses(2)).toEqual([
			{
				time: expect.any(String),
				principal: 'chat',
				child: true,
				tool: 'fetch_notes',
				scope: 'read',
				resource: [],
				decision: 'allow',
			},
			{
				time: expect.any(String),
				principal: 'voice',
				tool: 'save_notes',
				scope: 'write',
				resource: [],
				decision: 'deny',
			},
		]);
	});
});
