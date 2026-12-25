import '@/i18n';
import { render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { VoicePanel } from '../../../src/renderer/src/pages/home/Voice';
import {
	useRealtimeVoice,
	type RealtimeVoiceUiStatus,
} from '../../../src/renderer/src/pages/home/hooks/useRealtimeVoice';

jest.mock('react-router-dom', () => ({
	useNavigate: () => jest.fn(),
}));

jest.mock('@/pages/home/hooks/useRealtimeVoice', () => ({
	useRealtimeVoice: jest.fn(),
}));

const mockedUseRealtimeVoice = jest.mocked(useRealtimeVoice);

describe('VoicePanel', () => {
	beforeEach(() => {
		Object.defineProperty(window, 'win', { configurable: true, value: { close: jest.fn() } });
	});

	it.each<readonly [RealtimeVoiceUiStatus, boolean, string]>([
		['connecting', false, 'Connecting…'],
		['listening', false, 'Listening'],
		['listening', true, 'Microphone off'],
		['thinking', false, 'Thinking…'],
		['speaking', false, 'Speaking'],
	])('shows the %s listener state', (status, isMuted, expectedStatus) => {
		mockedUseRealtimeVoice.mockReturnValue({
			elapsedMs: 61_000,
			end: jest.fn(),
			errorMessage: null,
			isMuted,
			setMuted: jest.fn(),
			start: jest.fn(),
			status,
			stream: {} as MediaStream,
		} as ReturnType<typeof useRealtimeVoice>);

		render(<VoicePanel chatSessionId="chat-1" onClosed={jest.fn()} />);

		expect(screen.getByRole('status')).toHaveTextContent(expectedStatus);
		expect(screen.getByText('1:01')).toBeInTheDocument();
	});

	it('shows startup errors inside the standalone window', () => {
		mockedUseRealtimeVoice.mockReturnValue({
			elapsedMs: 0,
			end: jest.fn(),
			errorMessage: 'Microphone access was denied.',
			isMuted: false,
			setMuted: jest.fn(),
			start: jest.fn(),
			status: 'error',
			stream: null,
		} as ReturnType<typeof useRealtimeVoice>);

		render(<VoicePanel chatSessionId="chat-1" onClosed={jest.fn()} />);

		expect(screen.getByRole('alert')).toHaveTextContent('Microphone access was denied.');
		expect(screen.getByRole('alert')).toHaveClass(
			'border-destructive/40',
			'bg-destructive/10',
			'text-destructive'
		);
		expect(screen.getByRole('button', { name: 'End Voice' })).toHaveTextContent(
			'Close'
		);
	});

	it('starts once when mounted in Strict Mode', async () => {
		const start = jest.fn().mockResolvedValue(true);
		mockedUseRealtimeVoice.mockReturnValue({
			elapsedMs: 0,
			end: jest.fn(),
			errorMessage: null,
			isMuted: false,
			setMuted: jest.fn(),
			start,
			status: 'idle',
			stream: null,
		} as ReturnType<typeof useRealtimeVoice>);

		render(
			<StrictMode>
				<VoicePanel chatSessionId="chat-1" onClosed={jest.fn()} />
			</StrictMode>
		);

		await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
	});
});
