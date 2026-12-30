import { TOOL_SEARCH_ID } from '../../../../src/main/agent/runner/run_discovery';
import {
	llmBuildChatMessages,
	llmBuildMessages,
	llmBuildResponseInput,
	llmParseToolArgs,
	llmToTranscriptEntry,
} from '../../../../src/main/models/adapters/llm/llm_shared';

it('does not send an empty interrupted assistant message to OpenAI chat', () => {
	const transcript = [
		...llmToTranscriptEntry({ role: 'user', content: 'first request' }),
		...llmToTranscriptEntry({ role: 'assistant', content: [{ type: 'text', text: '' }] }),
		...llmToTranscriptEntry({ role: 'user', content: 'retry request' }),
	];

	expect(llmBuildChatMessages('', transcript)).toEqual([
		{ role: 'user', content: 'first request' },
		{ role: 'user', content: 'retry request' },
	]);
});

describe('a tool call in the history', () => {
	const history = (result?: unknown, content: unknown = 'On it.') =>
		llmToTranscriptEntry({ role: 'assistant', content, toolCalls: [{ id: 'call-1', name: 'browser_view', args: { page: 1 }, ...(result ? { result } : {}) }] } as never);
	const picture = { content: [{ type: 'text', text: 'The page' }, { type: 'image', mimeType: 'image/png', base64: 'cGFnZQ==' }], isError: false };

	it('gets an answer also when the run broke off, so that every provider takes it', () => {
		const entries = history();
		expect(llmBuildChatMessages('', entries).at(-1)).toEqual({ role: 'tool', tool_call_id: 'call-1', content: expect.stringContaining('cancelled') });
		expect(llmBuildResponseInput(entries).at(-1)).toMatchObject({ type: 'function_call_output', call_id: 'call-1', output: expect.stringContaining('cancelled') });
		expect(llmBuildMessages(entries).at(-1)).toMatchObject({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call-1', is_error: true }] });
	});

	it('hands over the pictures of its answer in the form each protocol knows', () => {
		const entries = history(picture);
		expect(llmBuildChatMessages('', [...entries, { role: 'user', content: 'Go on' }]).slice(1)).toEqual([
			{ role: 'tool', tool_call_id: 'call-1', content: 'The page' },
			{ role: 'user', content: [expect.objectContaining({ type: 'text' }), { type: 'image_url', image_url: { url: 'data:image/png;base64,cGFnZQ==' } }] },
			{ role: 'user', content: 'Go on' },
		]);
		expect(llmBuildResponseInput(entries).at(-1)).toMatchObject({ output: [{ type: 'input_text', text: 'The page' }, { type: 'input_image', image_url: 'data:image/png;base64,cGFnZQ==' }] });
		expect(llmBuildMessages(entries).at(-1)).toMatchObject({
			content: [{ content: [{ type: 'text', text: 'The page' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'cGFnZQ==' } }] }],
		});
	});

	it('keeps the signature of a provider for the model it came from only', () => {
		const signed = (id: string, model: string) => [{ type: 'provider_item', provider: 'google', item: { id, model, extra_content: { google: { thought_signature: 'signed' } } } }];
		const call = (content: unknown, modelId?: string) =>
			(llmBuildChatMessages('', history(picture, content), { modelId })[0] as unknown as { tool_calls: { extra_content?: unknown }[] }).tool_calls[0].extra_content;

		expect(call(signed('call-1', 'gemini'), 'gemini')).toEqual({ google: { thought_signature: 'signed' } });
		expect(call(signed('call-1', 'gemini'), 'other')).toBeUndefined();
		expect(call(signed('call-2', 'gemini'), 'gemini')).toBeUndefined();
	});

	it('opens only tools that wait to be loaded, and only from the tool search', () => {
		const found = (name: string) =>
			llmBuildMessages(
				llmToTranscriptEntry({ role: 'assistant', content: '', toolCalls: [{ id: 'call-1', name, args: {}, result: { content: JSON.stringify({ selectedToolIds: ['mail', 'delete_everything', 7] }), isError: false } }] } as never),
				new Set(['mail'])
			).at(-1)?.content as unknown as { content: unknown[] }[];

		expect(found(TOOL_SEARCH_ID)[0].content).toEqual([{ type: 'tool_reference', tool_name: 'mail' }]);
		expect(found('web_fetch')[0].content).toEqual([expect.objectContaining({ type: 'text' })]);
	});
});

it.each([
	['', {}],
	['{"a":1}', { a: 1 }],
	['[1]', { __parsed: [1] }],
	['{"a":', { __unparsed: '{"a":' }],
])('reads the arguments %s of a tool call without failing', (text, args) => {
	expect(llmParseToolArgs(text)).toEqual(args);
});
