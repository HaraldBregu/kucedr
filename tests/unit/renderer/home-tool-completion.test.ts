import { agentChatReducer } from '../../../src/renderer/src/pages/home/context/reducer';
import type {
	AgentChatState,
	AgentMessage,
} from '../../../src/renderer/src/pages/home/context/state';

it('replaces the edited turn and removes every later chat message', () => {
	const state: AgentChatState = {
		messages: [
			{ id: 'user-1', role: 'user', type: 'user', content: 'Original question' },
			{
				id: 'agent-1',
				role: 'agent',
				type: 'agent',
				content: 'Original answer',
				state: 'completed',
				tools: [],
			},
			{ id: 'user-2', role: 'user', type: 'user', content: 'Later question' },
		],
	};

	const updated = agentChatReducer(state, {
		type: 'resubmit_user_message',
		messageId: 'user-1',
		content: 'Updated question',
		agentMessageId: 'agent-replacement',
	});

	expect(updated.messages).toEqual([
		{ id: 'user-1', role: 'user', type: 'user', content: 'Updated question' },
		expect.objectContaining({ id: 'agent-replacement', role: 'agent', state: 'thinking' }),
	]);
	expect(updated.activeAgentId).toBe('agent-replacement');
});

it('keeps screen source selection on its dedicated chat component', () => {
	const message: AgentMessage = {
		id: 'agent-1',
		role: 'agent',
		type: 'agent',
		content: '',
		runId: 'run-1',
		state: 'using_tools',
		tools: [
			{
				toolCallId: 'source-1',
				type: 'select_screen_source',
				state: 'input-available',
				input: { sources: [{ id: 'screen:1', name: 'Display 1', type: 'screen' }] },
			},
		],
	};
	const state: AgentChatState = {
		messages: [message],
		activeAgentId: message.id,
		activeRunId: message.runId,
	};

	const requested = agentChatReducer(state, {
		type: 'apply_response_event',
		receivedAtMs: 100,
		event: {
			type: 'user_input_request',
			runId: 'run-1',
			requestId: 'request',
			toolCallId: 'source-1',
			inputFingerprint: 'fingerprint',
			expiresAt: new Date(Date.now() + 60_000).toISOString(),
			questions: [],
		},
	});

	expect((requested.messages[0] as AgentMessage).tools[0]).toMatchObject({
		type: 'select_screen_source',
		input: { sources: [{ id: 'screen:1', name: 'Display 1', type: 'screen' }] },
	});
});

it('settles a tool still shown as running when its agent run completes', () => {
	const message: AgentMessage = {
		id: 'agent-1',
		role: 'agent',
		type: 'agent',
		content: '',
		runId: 'run-1',
		state: 'using_tools',
		tools: [
			{
				toolCallId: 'tool-1',
				type: 'read',
				state: 'input-available',
				input: { path: 'README.md' },
			},
		],
	};
	const state: AgentChatState = {
		messages: [message],
		activeAgentId: message.id,
		activeRunId: message.runId,
	};

	const completed = agentChatReducer(state, {
		type: 'complete_active',
		response: 'Done',
		completedAtMs: 100,
	});
	const completedMessage = completed.messages[0] as AgentMessage;

	expect(completedMessage.state).toBe('completed');
	expect(completedMessage.tools[0].state).toBe('output-available');
});

it('stops a running tool when its agent run is cancelled', () => {
	const message: AgentMessage = {
		id: 'agent-1',
		role: 'agent',
		type: 'agent',
		content: '',
		runId: 'run-1',
		state: 'using_tools',
		tools: [
			{
				toolCallId: 'image-1',
				type: 'media',
				state: 'input-available',
				input: { kind: 'image', prompt: 'A mountain' },
			},
		],
	};
	const state: AgentChatState = {
		messages: [message],
		activeAgentId: message.id,
		activeRunId: message.runId,
	};

	const cancelled = agentChatReducer(state, {
		type: 'cancel_active',
		completedAtMs: 100,
	});
	const cancelledMessage = cancelled.messages[0] as AgentMessage;

	expect(cancelledMessage.tools[0]).toMatchObject({
		state: 'output-error',
		status: 'error',
	});
});

it('stops a running tool when its agent run fails', () => {
	const message: AgentMessage = {
		id: 'agent-1',
		role: 'agent',
		type: 'agent',
		content: '',
		runId: 'run-1',
		state: 'using_tools',
		tools: [
			{
				toolCallId: 'image-1',
				type: 'media',
				state: 'input-available',
				input: { kind: 'image', prompt: 'A mountain' },
			},
		],
	};
	const state: AgentChatState = {
		messages: [message],
		activeAgentId: message.id,
		activeRunId: message.runId,
	};

	const failed = agentChatReducer(state, {
		type: 'error_active',
		errorText: 'Image generation failed.',
		completedAtMs: 100,
	});
	const failedMessage = failed.messages[0] as AgentMessage;

	expect(failedMessage.tools[0]).toMatchObject({
		state: 'output-error',
		status: 'error',
	});
});

it('shows capability selection without creating a discovery tool card', () => {
	const message: AgentMessage = {
		id: 'agent-1',
		role: 'agent',
		type: 'agent',
		content: '',
		runId: 'run-1',
		state: 'thinking',
		tools: [],
	};
	const state: AgentChatState = {
		messages: [message],
		activeAgentId: message.id,
		activeRunId: message.runId,
	};
	const selecting = agentChatReducer(state, {
		type: 'apply_response_event',
		receivedAtMs: 100,
		event: { type: 'capability_resolution_start', agentId: 'main', runId: 'run-1' },
	});
	const selected = agentChatReducer(selecting, {
		type: 'apply_response_event',
		receivedAtMs: 101,
		event: {
			type: 'capability_resolution_result',
			agentId: 'main',
			runId: 'run-1',
			tools: ['read', 'edit', 'mcp__gmail__send'],
			services: [
				{ name: 'Read', displayName: 'Read', serviceKind: 'tool' },
				{ name: 'Edit', displayName: 'Edit', serviceKind: 'tool' },
				{ name: 'Send', displayName: 'Gmail', serviceKind: 'mcp', serviceId: 'gmail' },
			],
			skills: [],
			directAnswer: false,
			decision: { mode: 'use_tools', reason: 'Tools selected for this run.' },
		},
	});
	const selectedMessage = selected.messages[0] as AgentMessage;

	expect(selectedMessage.tools).toEqual([]);
	expect(selectedMessage.toolSelection).toEqual({
		state: 'selected',
		names: ['Gmail', 'Read', 'Edit'],
	});
});
