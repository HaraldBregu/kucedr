import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SetupChatStep } from '../../../src/renderer/src/pages/start/components/SetupChatStep';
import { SetupVoiceStep } from '../../../src/renderer/src/pages/start/components/SetupVoiceStep';
import type { ModelServiceStateMap } from '../../../src/renderer/src/pages/start/setupTypes';

jest.mock('@/components/model-provider-select', () => ({
	ModelProviderSelect: ({
		buttonClassName,
		idPrefix,
		onChange,
		disabled,
	}: {
		buttonClassName?: string;
		idPrefix: string;
		onChange: (providerId: string, modelId: string) => void;
		disabled?: boolean;
	}) => (
		<button
			className={buttonClassName}
			data-testid={`${idPrefix}-select`}
			type="button"
			disabled={disabled}
			onClick={() => onChange('openai', 'test-model')}
		>
			Select model
		</button>
	),
	toModelProviderGroups: () => [],
}));

jest.mock('../../../src/renderer/src/pages/settings/pages/assistant/voice', () => ({
	__esModule: true,
	default: ({
		buttonClassName,
		buttonDropdown,
		icon,
		selectDefaultModel,
		showSelectedModel,
		showFieldLabel,
	}: {
		buttonClassName?: string;
		buttonDropdown?: boolean;
		icon?: unknown;
		selectDefaultModel?: boolean;
		showSelectedModel?: boolean;
		showFieldLabel?: boolean;
	}) => (
		<div
			data-default-model={String(selectDefaultModel)}
			data-button-dropdown={String(buttonDropdown)}
			data-button-class-name={buttonClassName}
			data-has-icon={String(Boolean(icon))}
			data-show-selected-model={String(showSelectedModel)}
			data-show-field-label={String(showFieldLabel)}
			data-testid="setup-realtime"
		>
			Realtime conversation
		</div>
	),
}));

const EMPTY_SERVICE = { providerId: '', modelId: '', modelGroups: [] };
const SERVICE_STATES: ModelServiceStateMap = {
	assistant: EMPTY_SERVICE,
	health: EMPTY_SERVICE,
	tasks: EMPTY_SERVICE,
	voice: EMPTY_SERVICE,
	transcription: EMPTY_SERVICE,
	image: EMPTY_SERVICE,
	video: EMPTY_SERVICE,
	audio: EMPTY_SERVICE,
};

beforeEach(() => {
	window.agent = {
	} as never;
});

it('shows only chat and tool configuration on Chat assistant', () => {
	render(
		<SetupChatStep
			serviceStates={SERVICE_STATES}
			loadingModels={false}
			savingConfig={false}
			onServiceChange={jest.fn()}
		/>
	);
	expect(screen.getByRole('heading', { name: 'Chat assistant' })).toBeInTheDocument();
	const chat = screen.getByRole('region', { name: 'Chat Assistant' });
	expect(within(chat).getByTestId('setup-assistant')).toHaveTextContent('Chat model');
	expect(within(chat).queryByTestId('setup-compaction')).not.toBeInTheDocument();
	const tools = screen.getByRole('region', { name: 'Media tools' });
	for (const id of ['image', 'video', 'audio']) {
		expect(within(tools).getByTestId(`setup-${id}-select`)).toBeInTheDocument();
	}
	expect(within(tools).queryByRole('combobox', { name: 'Search Engine' })).not.toBeInTheDocument();
	expect(screen.queryByRole('region', { name: 'Search providers' })).not.toBeInTheDocument();
	for (const id of ['voice', 'transcription', 'realtime', 'health', 'tasks']) {
		expect(screen.queryByTestId(`setup-${id}`)).not.toBeInTheDocument();
	}
});

it('shows live conversation and media tools on Voice assistant', () => {
	render(
		<SetupVoiceStep
			serviceStates={SERVICE_STATES}
			loadingModels={false}
			savingConfig={false}
			onServiceChange={jest.fn()}
		/>
	);
	expect(screen.getByRole('heading', { name: 'Voice assistant' })).toBeInTheDocument();
	const voice = screen.getByRole('region', { name: 'Voice Assistant' });
	const media = screen.getByRole('region', { name: 'Media tools' });
	for (const id of ['image', 'video', 'audio']) {
		expect(within(media).getByTestId(`setup-${id}-select`)).toBeInTheDocument();
	}
	for (const id of ['voice', 'transcription']) {
		expect(within(voice).queryByTestId(`setup-${id}-select`)).not.toBeInTheDocument();
	}
	const realtime = within(voice).getByTestId('setup-realtime');
	expect(realtime).toHaveAttribute('data-default-model', 'false');
	expect(realtime).toHaveAttribute('data-show-selected-model', 'true');
	expect(realtime).toHaveAttribute('data-button-dropdown', 'true');
	for (const id of ['assistant', 'search', 'compaction']) {
		expect(screen.queryByTestId(`setup-${id}`)).not.toBeInTheDocument();
	}
});

it('uses the Assistant controls for a custom model provider', async () => {
	Object.defineProperty(window, 'provider', {
		configurable: true,
		value: {
			list: jest.fn().mockResolvedValue([
				{
					id: 'custom',
					name: 'Custom model provider',
					apiKey: 'custom-key',
					baseUrl: 'https://models.example/v1',
				},
			]),
			listCustomModels: jest.fn().mockResolvedValue(['llama3.2:3b', 'qwen3:8b']),
		},
	});
	const serviceStates = {
		...SERVICE_STATES,
		assistant: {
			providerId: 'custom',
			modelId: 'local',
			modelGroups: [
				{
					provider: { id: 'custom', name: 'Custom model provider', baseUrl: '' },
					models: [{ id: 'local', name: 'Local model' }],
				},
			],
		},
	};

	render(
		<SetupChatStep
			serviceStates={serviceStates}
			loadingModels={false}
			savingConfig={false}
			onServiceChange={jest.fn()}
		/>
	);

	await screen.findByTestId('setup-assistant-select');
	expect(window.provider.listCustomModels).toHaveBeenCalledWith({ id: 'custom' });
});
