import { act, renderHook, waitFor } from '@testing-library/react';
import { useHomeAgent } from '../../../src/renderer/src/pages/home/hooks/useHomeAgent';

const mockDispatch = jest.fn();
const mockSetMode = jest.fn();
const mockSetSessionId = jest.fn();
let mockSessionId = 'chat-one';
let mockMessages: { id: string; role: 'user' | 'agent'; content: string }[] = [];
const send = jest.fn();
const editUserMessage = jest.fn();
const firstMessage = { id: 'assistant-one', content: 'First suggestion.\nMore details.' };
const secondMessage = { id: 'assistant-two', content: 'Another suggestion.' };

jest.mock('../../../src/renderer/src/pages/home/context', () => ({
	useHomeAgentContext: () => ({ chatState: { messages: mockMessages }, dispatchChat: mockDispatch }),
	historyToChatMessages: () => mockMessages,
}));

jest.mock('../../../src/renderer/src/contexts/chat-session', () => ({
	useChatSession: () => ({ sessionId: mockSessionId, setSessionId: mockSetSessionId }),
}));


jest.mock('../../../src/renderer/src/lib/providers', () => ({
	providers: () => [],
	providerModels: (providerId: string) =>
		providerId === 'openrouter'
			? [
					{
						id: 'model-a',
						name: 'Model A',
						metadata: {
							effort: { strict: true },
							inputs: {
								reasoning: {
									type: 'object',
									properties: { effort: { type: 'string', enum: ['low', 'high'] } },
								},
							},
						},
					},
				]
			: [],
}));

beforeEach(() => {
	mockSessionId = 'chat-one';
	mockMessages = [];
	send.mockReset();
	editUserMessage.mockReset();
	mockDispatch.mockClear();
	mockSetMode.mockClear();
	mockSetSessionId.mockClear();
	send.mockImplementation(async (_message, { runId, sessionId }, onEvent) => {
		onEvent({ type: 'run_started', agentId: 'main', runId, sessionId });
		return 'Assistant response';
	});
	editUserMessage.mockResolvedValue(true);
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			send,
			editUserMessage,
			cancel: jest.fn().mockResolvedValue(true),
			getSessionSnapshot: jest.fn().mockResolvedValue({ messages: [] }),
			getSessionModel: jest.fn().mockResolvedValue(undefined),
			onResponse: jest.fn(() => () => undefined),
			onRunStarted: jest.fn(() => () => undefined),
			onSessionsChanged: jest.fn(() => () => undefined),
		},
	});
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { getPathForFile: jest.fn().mockReturnValue('') },
	});
});

it('resubmits an edited user message without adding it to the session twice', async () => {
	mockMessages = [
		{ id: 'user-1', role: 'user', content: 'Question' },
		{ id: 'agent-1', role: 'agent', content: 'Answer' },
		{ id: 'user-2', role: 'user', content: 'Next question' },
	];
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));

	await act(async () => {
		expect(await result.current.editUserMessage('user-1', 'Updated question')).toBe(true);
	});

	expect(editUserMessage).toHaveBeenCalledWith('chat-one', 1, 'Updated question');
	expect(mockDispatch).toHaveBeenCalledWith(
		expect.objectContaining({
			type: 'resubmit_user_message',
			messageId: 'user-1',
			content: 'Updated question',
		})
	);
	expect(send).toHaveBeenCalledWith(
		'Updated question',
		expect.objectContaining({ sessionId: 'chat-one', reuseLastUserMessage: true }),
		expect.any(Function)
	);
});

it('selects and replaces the reply target while preserving the draft and focusing the editor', async () => {
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	const focus = jest.fn();
	result.current.inputRef.current = { focus } as unknown as HTMLTextAreaElement;
	await act(async () => {
		result.current.setInput('My unfinished reply');
		result.current.replyToMessage(firstMessage);
	});

	expect(result.current.replyTo).toEqual(firstMessage);
	expect(result.current.input).toBe('My unfinished reply');
	expect(mockSetMode).toHaveBeenCalledWith('chat');
	await waitFor(() => expect(focus).toHaveBeenCalled());

	act(() => result.current.replyToMessage(secondMessage));
	expect(result.current.replyTo).toEqual(secondMessage);
	expect(result.current.input).toBe('My unfinished reply');

	act(() => result.current.clearReply());
	expect(result.current.replyTo).toBeNull();
	expect(result.current.input).toBe('My unfinished reply');
});

it('sends the selected context and displays the same quote without modifying the draft sent to the API', async () => {
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	await act(async () => {
		result.current.setInput('Please explain the first suggestion.');
		result.current.replyToMessage(firstMessage);
	});
	await act(async () => {
		expect(await result.current.handleSubmit()).toBe(true);
	});

	expect(send).toHaveBeenCalledWith(
		'Please explain the first suggestion.',
		expect.objectContaining({ replyTo: firstMessage.content, sessionId: 'chat-one' }),
		expect.any(Function)
	);
	expect(mockDispatch).toHaveBeenCalledWith(
		expect.objectContaining({
			type: 'submit_user_message',
			content:
				'> **Replying to Kucedr**\n> First suggestion.\n\nPlease explain the first suggestion.',
		})
	);
	expect(result.current.replyTo).toBeNull();
	expect(result.current.input).toBe('');
});

it('does not send an empty reply or discard its selected context', async () => {
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	await act(async () => result.current.replyToMessage(firstMessage));
	await act(async () => {
		expect(await result.current.handleSubmit()).toBe(false);
	});
	expect(send).not.toHaveBeenCalled();
	expect(result.current.replyTo).toEqual(firstMessage);
});

it('shows submitted file metadata immediately in an attachment-only turn', async () => {
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	const file = new File(['notes'], 'brief.txt', { type: 'text/plain' });
	Object.defineProperty(file, 'arrayBuffer', {
		value: async () => new TextEncoder().encode('notes').buffer,
	});
	await act(async () => {
		expect(await result.current.handleSubmit([file])).toBe(true);
	});

	expect(mockDispatch).toHaveBeenCalledWith(
		expect.objectContaining({
			type: 'submit_user_message',
			content: '',
			attachments: [
				expect.objectContaining({
					type: 'attachment',
					kind: 'text',
					name: 'brief.txt',
					mimeType: 'text/plain',
					bytes: 5,
					file,
				}),
			],
		})
	);
});

it('clears reply context when changing sessions or resetting the chat', async () => {
	const { result, rerender } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	await act(async () => result.current.replyToMessage(firstMessage));
	mockSessionId = 'chat-two';
	rerender();
	expect(result.current.replyTo).toBeNull();
	await act(async () => result.current.replyToMessage(secondMessage));
	act(() => result.current.resetChat());
	expect(result.current.replyTo).toBeNull();
});

it('uses the saved effort for the selected model when sending a prompt', async () => {
	localStorage.setItem(`model-effort:${JSON.stringify(['openai', 'model-a'])}`, 'high');
	Object.assign(window.agent, {
		getProvider: jest.fn().mockResolvedValue({ id: 'openai' }),
		getModelId: jest.fn().mockResolvedValue('model-a'),
	});
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	await act(async () => {
		result.current.setInput('Hello');
	});
	await act(async () => {
		await result.current.handleSubmit();
	});
	expect(send).toHaveBeenCalledWith(
		'Hello',
		expect.objectContaining({ effort: 'high' }),
		expect.any(Function)
	);
	localStorage.clear();
});

it('does not send an outdated OpenRouter effort that the model no longer supports', async () => {
	localStorage.setItem(`model-effort:${JSON.stringify(['openrouter', 'model-a'])}`, 'none');
	Object.assign(window.agent, {
		getProvider: jest.fn().mockResolvedValue({ id: 'openrouter' }),
		getModelId: jest.fn().mockResolvedValue('model-a'),
	});
	const { result } = renderHook(() => useHomeAgent({ setMode: mockSetMode }));
	await act(async () => { result.current.setInput('Hello'); });
	await act(async () => { await result.current.handleSubmit(); });
	expect(send.mock.calls[0][1].effort).toBeUndefined();
	localStorage.clear();
});
