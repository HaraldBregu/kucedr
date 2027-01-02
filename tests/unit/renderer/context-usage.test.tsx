import { act, render, screen, fireEvent } from '@testing-library/react';
import i18next from 'i18next';
import en from '../../../resources/i18n/en/main.json';
import { Usage } from '../../../src/renderer/src/pages/home/Usage';
import { contextTokens } from '../../../src/renderer/src/pages/home/tokens';
import {
	agentChatReducer,
	historyToChatMessages,
} from '../../../src/renderer/src/pages/home/context/reducer';
import type { AgentMessage } from '../../../src/renderer/src/pages/home/context/state';
import { flush } from './flush';

const message: AgentMessage = {
	id: 'a',
	role: 'agent',
	type: 'agent',
	content: 'answer',
	state: 'completed',
	tools: [],
	inputTokens: 900000,
	outputTokens: 900000,
	contextUsage: {
		providerId: 'openai',
		modelId: 'small',
		inputTokens: 400,
		outputTokens: 100,
		estimated: false,
		contextWindow: 1000,
	},
};

const getCredits = jest.fn();

beforeEach(() => {
	getCredits.mockReset().mockResolvedValue(0);
	Object.defineProperty(window, 'agent', { configurable: true, value: { getCredits } });
});

it('uses the last request instead of cumulative billing totals and updates for the draft', () => {
	expect(contextTokens([message], 'openai', 'small', '')).toMatchObject({
		tokens: 500,
		estimated: false,
	});
	expect(contextTokens([message], 'openai', 'small', 'abcdef')).toMatchObject({
		tokens: 502,
		estimated: true,
	});
});

it('resets the context baseline for the latest request after history is fitted', () => {
	const latest = {
		...message,
		id: 'b',
		contextUsage: { ...message.contextUsage!, inputTokens: 100, outputTokens: 10 },
	};
	expect(contextTokens([message, latest], 'openai', 'small', '').tokens).toBe(110);
	expect(contextTokens([message], 'openai', 'other', '').measured).toBe(false);
});

it('matches usage to the selected custom provider', () => {
	const local = { ...message, contextUsage: { ...message.contextUsage!, providerId: 'custom' } };
	expect(contextTokens([local], 'custom', 'small', '').tokens).toBe(500);
});

it('restores the latest per-request snapshot when assistant tool turns merge', () => {
	const restored = historyToChatMessages([
		{
			role: 'assistant',
			content: 'first',
			usage: { inputTokens: 400, outputTokens: 100, context: message.contextUsage },
		},
		{
			role: 'assistant',
			content: 'last',
			usage: {
				inputTokens: 100,
				outputTokens: 10,
				context: { ...message.contextUsage!, inputTokens: 100, outputTokens: 10 },
			},
		},
	]);
	expect(contextTokens(restored, 'openai', 'small', '').tokens).toBe(110);
});

it('stores estimated context even if provider output usage is unavailable', () => {
	const next = agentChatReducer(
		{ messages: [{ ...message, runId: 'r' }], activeAgentId: 'a', activeRunId: 'r' },
		{
			type: 'apply_response_event',
			receivedAtMs: 1,
			event: {
				type: 'model_usage',
				agentId: 'main',
				runId: 'r',
				usage: { context: { ...message.contextUsage!, inputTokens: 800, estimated: true } },
			},
		}
	);
	expect(contextTokens(next.messages, 'openai', 'small', '').tokens).toBe(900);
});

it('summarizes chat activity, latest reply speed, token volume and weighted cache hits', async () => {
	render(
		<Usage
			sessionId="chat-1"
			providerId="openai"
			modelId="small"
			messages={[
				{ id: 'u1', role: 'user', type: 'user', content: 'First' },
				{ ...message, inputTokens: 400, outputTokens: 100, cachedTokens: 200, tools: [{ type: 'tool', state: 'input-streaming', toolCallId: 'one' }] },
				{ id: 'u2', role: 'user', type: 'user', content: 'Next' },
				{ ...message, id: 'b', inputTokens: 100, outputTokens: 100, cachedTokens: 0, startedAtMs: 1000, completedAtMs: 3000 },
			]}
			draft=""
			hasAttachments={false}
		/>
	);
	expect(screen.getByText(/2 turns/)).toHaveTextContent('1 step');
	expect(screen.getByText(/50 tok\/s/)).toBeVisible();
	expect(screen.getByText(/700 tok/)).toHaveTextContent('Cache hit 40%');
	expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
});

it('shows accessible usage and gives the current limit priority over historical local settings', async () => {
	const { rerender } = render(
		<Usage
			sessionId="chat-1"
			providerId="openai"
			modelId="small"
			messages={[message]}
			draft=""
			hasAttachments={false}
			contextWindow={2000}
		/>
	);
	expect(screen.getByRole('button')).toHaveTextContent('Context 25%');
	fireEvent.focus(screen.getByRole('button'));
	expect(screen.getByRole('button')).toHaveAccessibleName(`Context: 500 / ${(2000).toLocaleString()} tokens (25% used)`);
	rerender(
		<Usage
			sessionId="chat-1"
			providerId="openai"
			modelId="other"
			messages={[message]}
			draft=""
			hasAttachments={false}
		/>
	);
	expect(screen.getByRole('button')).toHaveTextContent('Context —');
	expect(screen.getByRole('button')).toHaveAccessibleName('Context window unavailable');
});

it('caps the percentage at 100 percent while retaining the full token count', async () => {
	render(
		<Usage
			sessionId="chat-1"
			providerId="openai"
			modelId="small"
			messages={[message]}
			draft=""
			hasAttachments={false}
			contextWindow={400}
		/>
	);
	expect(screen.getByRole('button')).toHaveTextContent('Context 100%');
	expect(screen.getByRole('button')).toHaveAccessibleName('Context: 500 / 400 tokens (100% used)');
});

it('preserves streamed output estimates when a legacy event has no context or provider usage', () => {
	const current = { ...message, runId: 'r', streamedChars: 90 };
	const next = agentChatReducer(
		{ messages: [current], activeAgentId: 'a', activeRunId: 'r' },
		{
			type: 'apply_response_event',
			receivedAtMs: 1,
			event: { type: 'model_usage', agentId: 'voice', runId: 'r' },
		}
	);
	expect(contextTokens(next.messages, 'openai', 'small', '').tokens).toBe(530);
});

describe('Kucedr tokens a chat has used', () => {
	const show = (sessionId: string, messages: AgentMessage[]) => (
		<Usage sessionId={sessionId} providerId="openai" modelId="small" messages={messages} draft="" hasAttachments={false} />
	);
	const credits = (): string[] => screen.queryAllByText(/Kucedr tokens/).map((item) => item.textContent ?? '');

	beforeEach(() => void i18next.addResourceBundle('en', 'translation', en, true, true));
	afterEach(() => void i18next.removeResourceBundle('en', 'translation'));

	it('are those of the open chat, read again after a reply and when another chat opens', async () => {
		getCredits.mockResolvedValue(1200);
		const { rerender } = render(show('chat-1', [message]));
		await flush();
		expect(getCredits.mock.calls).toEqual([['chat-1']]);
		expect(credits()).toEqual(['1,200 Kucedr tokens']);

		getCredits.mockResolvedValue(3400);
		rerender(show('chat-1', [message, { ...message, id: 'b', inputTokens: 10, outputTokens: 5 }]));
		await flush();
		expect(credits()).toEqual(['3,400 Kucedr tokens']);

		getCredits.mockResolvedValue(7);
		rerender(show('chat-2', []));
		await flush();
		expect(getCredits).toHaveBeenLastCalledWith('chat-2');
		expect(credits()).toEqual(['7 Kucedr tokens']);
	});

	it('are not shown as those of a chat that is no longer open', async () => {
		let answer = (_value: number): void => undefined;
		getCredits.mockImplementation((id: string) => (id === 'slow' ? new Promise<number>((resolve) => (answer = resolve)) : Promise.resolve(5)));
		const { rerender } = render(show('slow', []));
		rerender(show('quick', []));
		await flush();
		await act(async () => answer(900));
		expect(credits()).toEqual(['5 Kucedr tokens']);
	});

	it.each([
		['none were used', () => Promise.resolve(0)],
		['they cannot be read', () => Promise.reject(new Error('no'))],
	])('are left out when %s', async (_name, read) => {
		getCredits.mockImplementation(read);
		render(show('chat-1', [message]));
		await flush();
		expect(credits()).toEqual([]);
	});
});
