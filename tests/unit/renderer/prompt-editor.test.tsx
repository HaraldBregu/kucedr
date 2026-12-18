import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PromptEditor } from '@/components/prompt-editor';
import {
	PromptInput,
	PromptInputAction,
	PromptInputActions,
} from '@/components/ui/prompt-input';

jest.mock('@/components/ui/bar-wave-animation', () => ({
	BarWaveAnimation: () => <div data-testid="voice-waveform" />,
}));

jest.mock('@/components/voice-agent-visual', () => ({
	VoiceAgentVisual: ({ appearance, state }: { appearance: string; state: string }) => (
		<div data-testid="persona" data-appearance={appearance} data-state={state} />
	),
}));

jest.mock('@/contexts', () => ({
	useApp: () => ({ voiceAgentAppearance: 'persona' }),
}));

jest.mock('@/components/text-editor', () => {
	const React = jest.requireActual<typeof import('react')>('react');
	return {
		TextEditor: ({
			value,
			onEditorReady,
			onVisualLineChange,
			className,
		}: {
			value?: string;
			onEditorReady?: (editor: { view: { dom: HTMLDivElement } }) => void;
			onVisualLineChange?: (hasMultipleLines: boolean) => void;
			className?: string;
		}) => {
			const editor = React.useRef<{ view: { dom: HTMLDivElement } } | null>(null);
			return React.createElement(
				'div',
				{ className },
				React.createElement(
					'div',
					{
						ref: (element: HTMLDivElement | null) => {
							if (!element) return;
							editor.current ??= { view: { dom: element } };
							onEditorReady?.(editor.current);
							onVisualLineChange?.(Boolean(value && value.length > 40));
						},
						role: 'textbox',
					},
					value
				)
			);
		},
	};
});

describe('PromptEditor', () => {
	it('keeps disabled actions hoverable when their disabled tooltip is enabled', () => {
		render(
			<PromptInput
				actions={
					<PromptInputActions>
						<PromptInputAction
							tooltip="Choose a speech-to-text provider and model in Settings."
							showTooltipWhenDisabled
							delay={0}
						>
							<button type="button" aria-label="Record voice" disabled>
								Record voice
							</button>
						</PromptInputAction>
					</PromptInputActions>
				}
			>
				<span />
			</PromptInput>
		);

		const voiceButton = screen.getByRole('button', { name: 'Record voice' });
		expect(voiceButton).toBeDisabled();
		expect(voiceButton.parentElement).toHaveClass('inline-flex');
	});

	it('expands when text wraps to another visual line and collapses when cleared', async () => {
		jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
		const { container, rerender } = render(
			<PromptEditor
				value=""
				leadingAction={<button>Attach</button>}
				actions={<button>Send</button>}
			/>
		);
		const prompt = container.querySelector('[data-expanded]');
		const attachmentButton = screen.getByRole('button', { name: 'Attach' });
		const sendButton = screen.getByRole('button', { name: 'Send' });
		attachmentButton.focus();

		await waitFor(() => expect(prompt).toHaveAttribute('data-expanded', 'false'));
		expect(prompt?.firstElementChild?.firstElementChild).toHaveClass('min-h-12');
		expect(prompt).toHaveClass('rounded-full');
		await waitFor(() => expect(prompt).toHaveStyle({ borderRadius: '28px' }));

		rerender(
			<PromptEditor
				value={'A long prompt that needs more vertical space. '.repeat(3)}
				leadingAction={<button>Attach</button>}
				actions={<button>Send</button>}
			/>
		);
		await waitFor(() => expect(prompt).toHaveAttribute('data-expanded', 'true'));
		expect(screen.getByRole('button', { name: 'Attach' })).toBe(attachmentButton);
		expect(screen.getByRole('button', { name: 'Send' })).toBe(sendButton);
		expect(attachmentButton).toHaveFocus();
		expect(prompt?.firstElementChild?.firstElementChild).toHaveClass('min-h-24');
		expect(prompt).toHaveClass('rounded-xl');
		await waitFor(() => expect(prompt).toHaveStyle({ borderRadius: '12px' }));

		rerender(
			<PromptEditor
				value=""
				leadingAction={<button>Attach</button>}
				actions={<button>Send</button>}
			/>
		);
		await waitFor(() => expect(prompt).toHaveAttribute('data-expanded', 'false'));
		expect(prompt?.firstElementChild?.firstElementChild).toHaveClass('min-h-12');
		expect(prompt).toHaveClass('rounded-full');
		await waitFor(() => expect(prompt).toHaveStyle({ borderRadius: '28px' }));
		expect(screen.getByRole('button', { name: 'Attach' })).toBe(attachmentButton);
		expect(screen.getByRole('button', { name: 'Send' })).toBe(sendButton);
		expect(attachmentButton).toHaveFocus();
	});

	it('hides the prompt text input while keeping the controls when hideEditor is set', () => {
		render(
			<PromptEditor
				value=""
				detachedControls
				hideEditor
				leadingAction={<button>Voice</button>}
				trailingAction={<button>Generate</button>}
			/>
		);

		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Voice' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Generate' })).toBeInTheDocument();
	});

	it('shows only the persona and a top-right stop control during Voice', async () => {
		const onVoiceEnd = jest.fn();
		const { container } = render(
			<PromptEditor
				value=""
				leadingAction={<button>Attach</button>}
				actions={<button>Send</button>}
				voiceMode="conversation"
				voiceStatus="Kucedr is speaking…"
				voiceElapsedMs={10_000}
				voicePersonaState="speaking"
				voiceMuted={false}
				onVoiceEnd={onVoiceEnd}
			/>
		);

		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
		expect(await screen.findByTestId('persona')).toHaveAttribute('data-state', 'speaking');
		expect(container.querySelector('[data-voice-mode="conversation"]')).toHaveClass(
			'rounded-[1.75rem]'
		);
		expect(screen.queryByRole('status')).not.toBeInTheDocument();
		expect(screen.queryByText('0:10')).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Mute' })).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: 'End Voice' }));
		expect(onVoiceEnd).toHaveBeenCalled();
	});
});
