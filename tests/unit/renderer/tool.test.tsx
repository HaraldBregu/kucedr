import { render, screen } from '@testing-library/react';
import { Tool } from '../../../src/renderer/src/components/prompt-kit/tool';
import * as providers from '../../../src/renderer/src/lib/providers';

it('uses catalog service icons, provider theme icons, and the default for custom or iconless MCPs', () => {
	jest.spyOn(providers, 'mcps').mockReturnValue([
		{
			id: 'notion',
			name: 'Notion',
			type: 'mcp',
			provider: {
				id: 'notion',
				name: 'Notion',
				baseUrl: '',
				iconLightUrl: 'notion-light.svg',
				iconDarkUrl: 'notion-dark.svg',
			},
		},
		{
			id: 'google-docs',
			name: 'Docs',
			type: 'mcp',
			iconLightUrl: 'docs.svg',
			provider: {
				id: 'google',
				name: 'Google',
				baseUrl: '',
				iconDarkUrl: 'google.svg',
			},
		},
		{
			id: 'iconless',
			name: 'Iconless',
			type: 'mcp',
			provider: { id: 'iconless', name: 'Iconless', baseUrl: '' },
		},
	]);
	const { container, rerender } = render(
		<Tool toolPart={{ type: 'mcp__notion__search', state: 'input-available' }} />
	);
	expect(container.querySelector('img.dark\\:hidden')).toHaveAttribute('src', 'notion-light.svg');
	expect(container.querySelector('img.dark\\:block')).toHaveAttribute('src', 'notion-dark.svg');
	expect(container.querySelector('img')?.parentElement).toHaveClass('size-3.5');

	rerender(
		<Tool
			toolPart={{
				type: 'read_document',
				serviceKind: 'mcp',
				serviceId: 'google-docs',
				state: 'output-available',
			}}
		/>
	);
	expect([...container.querySelectorAll('img')].map((image) => image.src)).toEqual([
		'http://localhost/docs.svg',
		'http://localhost/docs.svg',
	]);
	for (const serviceId of ['iconless', 'custom-server']) {
		rerender(
			<Tool
				toolPart={{
					type: `mcp__${serviceId}__search`,
					serviceKind: 'mcp',
					serviceId,
					state: 'output-error',
				}}
			/>
		);
		expect(container.querySelector('img')).not.toBeInTheDocument();
		expect(container.querySelector('svg.kucedr-icon-plug')).toBeInTheDocument();
	}
});

describe('subagents of a call', () => {
	const input = { tasks: [{ id: 'prices', task: 'Compare the prices' }, { id: 'news', task: 'Read the news' }] };
	const line = (id: string): HTMLElement => screen.getByText(id).parentElement!;

	it('show how each one is doing while they work', () => {
		render(
			<Tool
				toolPart={{ type: 'subagents', state: 'input-available', input, progress: { prices: { status: 'exhausted', toolCalls: 9 }, news: { status: 'working', toolCalls: 1 } } }}
			/>
		);
		expect(line('prices')).toHaveTextContent(/exhausted$/);
		expect(screen.getByLabelText('prices exhausted')).toBeInTheDocument();
		expect(screen.getByLabelText('news working')).toBeInTheDocument();
		expect(line('news')).toHaveTextContent('chat.tool.subagentCalls');
	});

	it('show how each one ended, over what was last heard of it', () => {
		render(
			<Tool
				toolPart={{
					type: 'subagents',
					state: 'output-available',
					input,
					output: JSON.stringify([{ id: 'prices', status: 'completed', text: 'Shop A.' }, { id: 'news', status: 'failed', text: '' }]),
					progress: { prices: { status: 'working', toolCalls: 3 }, news: { status: 'working', toolCalls: 1 } },
				}}
			/>
		);
		expect(screen.getByLabelText('prices completed')).toBeInTheDocument();
		expect(screen.getByLabelText('news failed')).toBeInTheDocument();
	});

	it('do not look like they are working when the call was refused', () => {
		render(<Tool toolPart={{ type: 'subagents', state: 'output-error', input, output: 'At most nine tasks.', errorText: 'At most nine tasks.' }} />);
		expect(screen.getByLabelText('prices failed')).toBeInTheDocument();
		expect(screen.getByLabelText('news failed')).toBeInTheDocument();
	});
});
