import '@/i18n';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AssistantMessage } from '../../../src/renderer/src/pages/home/components/AssistantMessage';
import type { AgentMessage } from '../../../src/renderer/src/pages/home/context';
import { historyToChatMessages } from '../../../src/renderer/src/pages/home/context/reducer';

jest.mock('react-markdown', () => ({ defaultUrlTransform: (url: string) => url }));
jest.mock('@/components/prompt-kit/markdown', () => ({
	Markdown: ({
		children,
		components,
	}: {
		children: string;
		components: { img: (props: { src: string; alt: string }) => React.ReactNode };
	}) => {
		const image = /!\[([^\]]*)\]\(([^)]+)\)/.exec(children);
		return image ? components.img({ alt: image[1], src: image[2] }) : <div>{children}</div>;
	},
}));
jest.mock('@/components/audio-player', () => ({
	AudioPlayer: ({ src }: { src: string }) => <div data-testid="generated-audio" data-src={src} />,
}));
jest.mock('@/components/video-player', () => ({
	VideoPlayer: ({ src }: { src: string }) => <div data-testid="generated-video" data-src={src} />,
}));
jest.mock('@/pages/home/hooks', () => ({
	useReadMessageAloud: () => ({
		speak: jest.fn(),
		isSpeaking: false,
		errorMessage: null,
		clearError: jest.fn(),
	}),
}));
jest.mock('@/hooks/use-plugin-scripts', () => ({
	usePluginScripts: () => ({
		loaded: true,
		byName: new Map([['chart', { name: 'chart', title: 'Chart', height: 320 }]]),
		byFence: new Map(),
	}),
}));

beforeEach(() => {
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: {
			...window.app,
			getThemeData: jest.fn().mockResolvedValue({
				themeMode: 'light', isDark: false,
				colors: { background: '#ffffff', foreground: '#111111', 'chart-1': '#19635f' },
			}),
			onThemeModeChanged: jest.fn(() => () => undefined),
			hidden: jest.fn().mockResolvedValue([]),
		},
	});
	Object.defineProperty(window, 'scripts', {
		configurable: true,
		value: {
			render: jest.fn().mockResolvedValue('<html><head></head><body>Chart</body></html>'),
			frame: jest.fn().mockResolvedValue('kucedr-script://frame/chart'),
		},
	});
});

function message(content: string, tools: AgentMessage['tools'] = []): AgentMessage {
	return {
		id: 'assistant-1',
		role: 'agent',
		type: 'agent',
		content,
		state: 'completed',
		tools,
	};
}

it('shows the active Thinking label with its timer', () => {
	const thinking = { ...message(''), state: 'thinking' as const };
	render(<AssistantMessage message={thinking} isStreaming />);

	expect(screen.getByText('Thinking')).toBeInTheDocument();
	expect(screen.getByRole('timer')).toBeInTheDocument();
});

it('shows a failed MCP tool before its authorization request', () => {
	const { container } = render(
		<AssistantMessage
			message={{
				...message('', [
					{
						toolCallId: 'gmail-call',
						type: 'mcp__gmail__search',
						state: 'output-error',
						displayName: 'Search Gmail',
						output: { status: 'authorization_required' },
					},
					{
						toolCallId: 'gmail-auth',
						type: 'request_mcp_authorization',
						state: 'input-available',
						input: { serverId: 'gmail', toolName: 'Search Gmail' },
					},
				]),
				pendingUserInput: {
					requestId: 'request',
					runId: 'run',
					toolCallId: 'gmail-auth',
					inputFingerprint: 'fingerprint',
					expiresAt: new Date(Date.now() + 60_000).toISOString(),
					questions: [
						{ id: 'mcp-authorization', header: 'MCP', question: 'Authorize Gmail?', options: [] },
					],
				},
			}}
		/>
	);

	fireEvent.click(screen.getByRole('button', { name: 'Finished in 1s · 1 step' }));
	const failedCall = screen.getByText('Search Gmail');
	const authorization = screen.getByText('Authorize Gmail');
	expect(failedCall.compareDocumentPosition(authorization) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(container.querySelector('[aria-label="Failed"]')).toBeInTheDocument();
	expect(screen.getByText('After authorization, Search Gmail will be retried automatically.')).toBeInTheDocument();
});

it('does not load an arbitrary absolute image path from assistant Markdown', () => {
	render(<AssistantMessage message={message('![private](/Users/alice/private.png)')} />);

	expect(screen.getByRole('img', { name: 'private' })).not.toHaveAttribute('src');
});

it.each([
	['/tmp/100% done/a%20b.png', 'local-resource://file/tmp/100%25%20done/a%2520b.png'],
	['images/100% done.png', 'local-resource://agent/images/100%25%20done.png'],
])('shows a generated picture whose path has a percent sign: %s', (path, src) => {
	render(<AssistantMessage message={message('', [{ toolCallId: 'image-1', type: 'media', input: { kind: 'image' }, state: 'output-available', output: { path } }])} />);
	expect(screen.getByRole('img', { name: 'Generated image' })).toHaveAttribute('src', src);
});

it('encodes reserved pathname characters in generated media URLs', () => {
	render(
		<AssistantMessage
			message={message('', [
				{
					toolCallId: 'image-1',
					type: 'media',
					input: { kind: 'image' },
					state: 'output-available',
					output: { path: '/tmp/generated#draft?.png' },
				},
			])}
		/>
	);

	expect(screen.getByRole('img', { name: 'Generated image' })).toHaveAttribute(
		'src',
		'local-resource://file/tmp/generated%23draft%3F.png'
	);
});

it('shows a generated image picker and switches its selected image', () => {
	render(
		<AssistantMessage
			message={message(
				'Here are two choices:\n![first](/tmp/first.png)\n![second](/tmp/second.png)',
				[
					{
						toolCallId: 'images-1',
						type: 'media',
						input: { kind: 'image' },
						state: 'output-available',
						output: {
							images: [
								{ path: '/tmp/first.png', mimeType: 'image/png' },
								{ path: '/tmp/second.png', mimeType: 'image/png' },
							],
						},
					},
				]
			)}
		/>
	);

	expect(screen.getByRole('img', { name: 'Generated image 1 of 2' })).toHaveAttribute(
		'src',
		'local-resource://file/tmp/first.png'
	);
	expect(screen.getByRole('img', { name: 'Generated image 1 of 2' })).toHaveClass('object-contain');
	expect(screen.getByLabelText('Generated images')).toHaveClass('flex');
	expect(screen.getByLabelText('Choose generated image')).toHaveClass('flex-col');
	fireEvent.click(screen.getByRole('button', { name: 'Show generated image 2 of 2' }));
	expect(screen.getByRole('img', { name: 'Generated image 2 of 2' })).toHaveAttribute(
		'src',
		'local-resource://file/tmp/second.png'
	);
	expect(screen.getByRole('button', { name: 'Show generated image 2 of 2' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(screen.getByRole('button', { name: 'Show generated image 2 of 2' })).not.toHaveClass(
		'border-primary'
	);
	expect(screen.getByRole('button', { name: 'Show generated image 1 of 2' })).toHaveClass(
		'brightness-50'
	);
	expect(screen.getByText(/Here are two choices/)).toBeInTheDocument();
});

it('pages in the viewer through the pictures of the reply only, not to the picture of the bot', () => {
	const bot = { id: 'ada', name: 'Ada', avatar: { from: '#112233', to: '#112233', angle: 0, shadow: 'none', file: 'ada.png' } };
	const { container } = render(
		<AssistantMessage
			message={message('![Chart](data:image/png;base64,QQ==)')}
			bot={bot as never}
			showHeader
		/>
	);
	const avatar = container.querySelector<HTMLImageElement>('img[src*="ada.png"]')!;
	fireEvent.click(avatar);
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	fireEvent.click(screen.getByRole('img', { name: 'Chart' }));
	expect(within(screen.getByRole('dialog')).getByRole('img', { name: 'Chart' })).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Previous image' })).not.toBeInTheDocument();
});

it('groups images from separate image tool calls into one picker', () => {
	render(
		<AssistantMessage
			message={message('', [
				{
					toolCallId: 'image-1',
					type: 'media',
					input: { kind: 'image' },
					state: 'output-available',
					output: { path: '/tmp/first.png' },
				},
				{
					toolCallId: 'image-2',
					type: 'media',
					input: { kind: 'image' },
					state: 'output-available',
					output: { path: '/tmp/second.png' },
				},
			])}
		/>
	);

	expect(screen.getByRole('img', { name: 'Generated image 1 of 2' })).toHaveAttribute(
		'src',
		'local-resource://file/tmp/first.png'
	);
	expect(screen.getByRole('button', { name: 'Show generated image 1 of 2' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Show generated image 2 of 2' })).toBeInTheDocument();
});

it('shows image pickers from restored tool output', () => {
	render(
		<AssistantMessage
			message={message('', [
				{
					toolCallId: 'images-1',
					type: 'media',
					input: { kind: 'image' },
					state: 'output-available',
					output: JSON.stringify({
						images: [
							{ path: '/tmp/first.png', mimeType: 'image/png' },
							{ path: '/tmp/second.png', mimeType: 'image/png' },
						],
					}),
				},
			])}
		/>
	);

	expect(screen.getByRole('img', { name: 'Generated image 1 of 2' })).toHaveAttribute(
		'src',
		'local-resource://file/tmp/first.png'
	);
});

it.each(['live', 'restored'] as const)(
	'renders library media and explicitly requested paths from %s tool outputs',
	(mode) => {
		const locations = ['/Users/test/.kucedr/library', '/Users/test/Chosen #à'];
		const tools: AgentMessage['tools'] = locations.flatMap((directory, index) =>
			['image', 'video', 'sound'].map((kind) => {
				const extension = kind === 'image' ? 'png' : kind === 'video' ? 'mp4' : 'wav';
				const output = { path: `${directory}/media ${index}.${extension}` };
				return {
					toolCallId: `${kind}-${index}`,
					type: 'media',
					input: { kind },
					state: 'output-available' as const,
					output: mode === 'restored' ? JSON.stringify(output) : output,
				};
			})
		);
		render(<AssistantMessage message={message('', tools)} />);
		expect(screen.getByRole('img', { name: 'Generated image 1 of 2' })).toHaveAttribute(
			'src',
			'local-resource://file/Users/test/.kucedr/library/media%200.png'
		);
		fireEvent.click(screen.getByRole('button', { name: 'Show generated image 2 of 2' }));
		expect(screen.getByRole('img', { name: 'Generated image 2 of 2' })).toHaveAttribute(
			'src',
			'local-resource://file/Users/test/Chosen%20%23%C3%A0/media%201.png'
		);
		for (const [testId, extension] of [['generated-video', 'mp4'], ['generated-audio', 'wav']]) {
			const players = screen.getAllByTestId(testId);
			expect(players[0]).toHaveAttribute(
				'data-src',
				`local-resource://file/Users/test/.kucedr/library/media%200.${extension}`
			);
			expect(players[1]).toHaveAttribute(
				'data-src',
				`local-resource://file/Users/test/Chosen%20%23%C3%A0/media%201.${extension}`
			);
		}
	}
);

it.each([
	['microphone', 'record_start'], ['microphone', 'record_status'], ['microphone', 'record_stop'],
	['camera', 'record_start'], ['camera', 'record_status'], ['camera', 'record_stop'],
	['screen', 'record_start'], ['screen', 'record_status'], ['screen', 'record_stop'],
])('renders completed %s recording %s output with the correct WebM player', (source, action) => {
	render(<AssistantMessage message={message('', [{
		toolCallId: 'recording', type: 'application', state: 'output-available', input: { source, action },
		output: JSON.stringify({ path: '/Users/test/.kucedr/library/capture.webm', status: 'completed' }),
	}])} />);
	expect(screen.getByTestId(source === 'microphone' ? 'generated-audio' : 'generated-video'))
		.toHaveAttribute('data-src', 'local-resource://file/Users/test/.kucedr/library/capture.webm');
});

it('does not load unfinished, cancelled or failed recordings', () => {
	const tools: AgentMessage['tools'] = ['selecting', 'recording', 'stopping', 'saving', 'cancelled', 'error']
		.map((status) => ({
			toolCallId: status, type: 'application', state: 'output-available', input: { source: 'microphone', action: 'record_status' },
			output: { path: `/Users/test/.kucedr/library/${status}.webm`, status },
		}));
	tools.push({
		toolCallId: 'failed', type: 'application', state: 'output-error', input: { source: 'camera', action: 'record_status' },
		output: { path: '/Users/test/.kucedr/library/failed.webm', status: 'completed' },
	});
	render(<AssistantMessage message={message('', tools)} />);
	expect(screen.queryByTestId('generated-audio')).not.toBeInTheDocument();
	expect(screen.queryByTestId('generated-video')).not.toBeInTheDocument();
});

it('shows one player when recorder status and stop return the same completed file', () => {
	render(<AssistantMessage message={message('', ['record_status', 'record_stop']
		.map((action) => ({
			toolCallId: action, type: 'application', state: 'output-available', input: { source: 'microphone', action },
			output: { path: '/Users/test/.kucedr/library/capture.webm', status: 'completed' },
		})))} />);
	expect(screen.getAllByTestId('generated-audio')).toHaveLength(1);
});

it('renders browser screenshots while keeping PDFs and unrelated tool paths out of the gallery', () => {
	render(<AssistantMessage message={message('', [
		{
			toolCallId: 'screenshot', type: 'use_web_browser', state: 'output-available',
			input: { action: 'screenshot' },
			output: JSON.stringify({ targetId: 't1', path: '/Users/test/.kucedr/library/browser.png' }),
		},
		{
			toolCallId: 'pdf', type: 'use_web_browser', state: 'output-available',
			input: { action: 'pdf' }, output: { path: '/Users/test/.kucedr/library/browser.pdf' },
		},
		{
			toolCallId: 'other', type: 'read_file', state: 'output-available',
			output: { path: '/Users/test/private.png' },
		},
	])} />);
	expect(screen.getAllByRole('img')).toHaveLength(1);
	expect(screen.getByRole('img', { name: 'Generated image' })).toHaveAttribute(
		'src', 'local-resource://file/Users/test/.kucedr/library/browser.png'
	);
});

it('renders embedded microphone WebM as audio', () => {
	render(<AssistantMessage message={message('![recording](/Users/test/.kucedr/library/capture.webm)', [{
		toolCallId: 'recording', type: 'application', state: 'output-available', input: { source: 'microphone', action: 'record_status' },
		output: { path: '/Users/test/.kucedr/library/capture.webm', status: 'completed' },
	}])} />);
	expect(screen.getAllByTestId('generated-audio')).toHaveLength(1);
	expect(screen.queryByTestId('generated-video')).not.toBeInTheDocument();
});

it('shows long assistant content in full without an expand control', () => {
	const { container } = render(
		<AssistantMessage message={message('x'.repeat(700))} />
	);
	const content = container.querySelector('[data-slot="assistant-message-content"]');

	expect(content).not.toHaveClass('max-h-40', 'overflow-hidden');
	expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Less' })).not.toBeInTheDocument();
});

it('replies to the selected assistant message', () => {
	const onReply = jest.fn();
	render(<AssistantMessage message={message('  The selected answer.  ')} onReply={onReply} />);
	fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
	expect(onReply).toHaveBeenCalledWith({ id: 'assistant-1', content: 'The selected answer.' });
});

it('shows every chart between ordinary tool calls', async () => {
	const tools: AgentMessage['tools'] = [
		{ toolCallId: 'search', type: 'search_web', state: 'output-available', output: 'Found data' },
		{ toolCallId: 'first', type: 'run_plugin_script', state: 'output-available', input: { name: 'chart', input: { title: 'First' } } },
		{ toolCallId: 'second', type: 'run_plugin_script', state: 'output-available', input: { name: 'chart', input: { title: 'Second' } } },
		{ toolCallId: 'read', type: 'read', state: 'output-available', output: 'Read data' },
	];
	render(<AssistantMessage message={message('', tools)} />);

	expect(await screen.findAllByTitle('Chart')).toHaveLength(2);
	expect(window.scripts.render).toHaveBeenNthCalledWith(1, 'chart', { title: 'First' }, 'light');
	expect(window.scripts.render).toHaveBeenNthCalledWith(2, 'chart', { title: 'Second' }, 'light');
});

it('waits for successful plugin execution before rendering its chart', async () => {
	const call: AgentMessage['tools'][number] = {
		toolCallId: 'chart', type: 'run_plugin_script', state: 'input-available',
		input: { name: 'chart', input: { title: 'Sales' } },
	};
	const { rerender } = render(<AssistantMessage message={message('', [call])} />);

	expect(window.scripts.render).not.toHaveBeenCalled();
	expect(screen.queryByTitle('Chart')).not.toBeInTheDocument();
	rerender(<AssistantMessage message={message('', [{ ...call, state: 'output-available', output: { ok: true } }])} />);
	expect(await screen.findByTitle('Chart')).toBeInTheDocument();
	expect(window.scripts.render).toHaveBeenCalledWith('chart', { title: 'Sales' }, 'light');
});

it('does not render failed plugin calls', () => {
	render(<AssistantMessage message={message('', [{
		toolCallId: 'chart', type: 'run_plugin_script', state: 'output-error',
		input: { name: 'chart', input: { title: 'Sales' } },
		errorText: 'Chart failed',
	}])} />);

	expect(window.scripts.render).not.toHaveBeenCalled();
	expect(screen.queryByTitle('Chart')).not.toBeInTheDocument();
});

it('renders a successful chart restored from persisted tool arguments and results', async () => {
	const input = { title: 'Restored sales' };
	const restored = historyToChatMessages([
		{ role: 'assistant', content: '', contentBlocks: [{
			type: 'tool_use', toolUseId: 'chart', toolName: 'run_plugin_script',
			toolArgs: { name: 'chart', input },
		}] },
		{ role: 'tool', toolUseId: 'chart', content: JSON.stringify({ ok: true }), status: 'ok' },
	])[0];
	if (!restored || restored.role !== 'agent') throw new Error('Expected restored assistant.');
	render(<AssistantMessage message={restored} />);

	expect(await screen.findByTitle('Chart')).toBeInTheDocument();
	expect(window.scripts.render).toHaveBeenCalledWith('chart', input, 'light');
});
