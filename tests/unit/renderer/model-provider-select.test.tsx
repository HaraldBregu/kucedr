import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModelProviderSelect } from '../../../src/renderer/src/components/model-provider-select';

beforeEach(() => localStorage.clear());

it.each([false, true])('reveals the current model when reopening (compact: %s)', async (compactPopover) => {
	const scrollIntoView = jest.fn();
	Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
	const user = userEvent.setup();
	function Picker(): React.JSX.Element {
		const [modelId, setModelId] = useState('a');
		return <ModelProviderSelect idPrefix="reopen" providerGroups={[{ id: 'openai', models: [{ id: 'a', name: 'Model A' }, { id: 'b', name: 'Model B' }] }]} providerId="openai" modelId={modelId} onChange={(_, id) => setModelId(id)} compactPopover={compactPopover} labels={{ label: 'Change model' }} />;
	}
	render(<Picker />);
	await user.click(screen.getByRole('button', { name: 'Change model' }));
	if (!compactPopover) await user.type(screen.getByRole('textbox'), 'Model B');
	await user.click(screen.getByRole('menuitemradio', { name: /Model B/ }));
	if (compactPopover) await user.click(document.body);
	await user.click(screen.getByRole('button', { name: 'Change model' }));
	const selected = screen.getByRole('menuitemradio', { name: /Model B/ });
	expect(selected).toHaveAttribute('aria-checked', 'true');
	expect(screen.getByRole('menuitemradio', { name: /Model A/ })).toBeInTheDocument();
	await waitFor(() => expect(scrollIntoView.mock.contexts).toContain(selected));
	if (!compactPopover) expect(screen.getByRole('textbox')).toHaveFocus();
	await user.click(screen.getByRole('textbox'));
	await user.type(screen.getByRole('textbox'), 'Model A');
	expect(screen.getByRole('menuitemradio', { name: /Model A/ })).toBeInTheDocument();
	expect(screen.queryByRole('menuitemradio', { name: /Model B/ })).not.toBeInTheDocument();
});

it('keeps an accessible selector name without rendering its field copy', () => {
	render(
		<ModelProviderSelect
			idPrefix="setup-model"
			providerGroups={[]}
			providerId=""
			modelId=""
			onChange={jest.fn()}
			showFieldLabel={false}
			labels={{ label: 'Model', description: 'Chat, reasoning, and planning.' }}
		/>
	);

	expect(screen.getByRole('button', { name: 'Model' })).toBeInTheDocument();
	expect(screen.queryByText('Model')).not.toBeInTheDocument();
	expect(screen.queryByText('Chat, reasoning, and planning.')).not.toBeInTheDocument();
});

it('filters models from the compact selection menu', async () => {
	const user = userEvent.setup();
	render(
		<ModelProviderSelect
			idPrefix="assistant-model"
			providerGroups={[
				{
					id: 'openai',
					models: [
						{ id: 'gpt-5', name: 'GPT-5' },
						{ id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
					],
				},
			]}
			providerId=""
			modelId=""
			onChange={jest.fn()}
			labels={{ label: 'Model' }}
		/>
	);

	await user.click(screen.getByRole('button', { name: 'Model' }));
	expect(await screen.findByText('GPT-5')).toBeInTheDocument();
	await user.type(screen.getByRole('textbox'), 'mini');
	expect(screen.getByText('GPT-4o Mini')).toBeInTheDocument();
	expect(screen.queryByText('GPT-5')).not.toBeInTheDocument();
});

it('shows the compact model name without a High suffix', async () => {
	const user = userEvent.setup();
	render(
		<ModelProviderSelect
			idPrefix="home-model"
			providerGroups={[{ id: 'anthropic', models: [{ id: 'opus', name: 'Opus 5 High' }] }]}
			providerId="anthropic"
			modelId="opus"
			onChange={jest.fn()}
			compactPopover
			labels={{ label: 'Change model' }}
		/>
	);

	const trigger = screen.getByRole('button', { name: 'Change model' });
	expect(trigger).toHaveTextContent('Opus 5');
	expect(trigger).not.toHaveTextContent('High');
	await user.click(trigger);
	expect(screen.getByRole('menuitemradio', { name: /Opus 5 High/ })).toBeInTheDocument();
});


it('closes the prompt picker after selecting a model', async () => {
	const user = userEvent.setup();
	function Picker(): React.JSX.Element {
		const [modelId, setModelId] = useState('a');
		return <ModelProviderSelect idPrefix="prompt" providerGroups={[{ id: 'openai', models: [{ id: 'a', name: 'Model A' }, { id: 'b', name: 'Model B' }] }]} providerId="openai" modelId={modelId} onChange={(_, id) => setModelId(id)} compactPopover labels={{ label: 'Change model' }} />;
	}
	render(<Picker />);
	await user.click(screen.getByRole('button', { name: 'Change model' }));
	await user.click(screen.getByRole('menuitemradio', { name: /Model B/ }));
	await waitFor(() => expect(screen.queryByRole('menuitemradio', { name: /Model B/ })).not.toBeInTheDocument());
	expect(screen.getByRole('button', { name: 'Change model' })).toHaveTextContent('Model B');
});


it('lists auto and discovered remote models in the provider picker', async () => {
	const user = userEvent.setup();
	const onChange = jest.fn();
	render(<ModelProviderSelect idPrefix="openrouter" providerGroups={[{ id: 'openrouter', discoveryLabel: 'Remote', models: [{ id: 'openrouter/auto', name: 'Auto Router' }, { id: 'example/model', name: 'Remote Model', discovered: true }] }]} providerId="openrouter" modelId="openrouter/auto" onChange={onChange} compactPopover labels={{ label: 'Change model' }} />);
	await user.click(screen.getByRole('button', { name: 'Change model' }));
	expect(screen.getByRole('menuitemradio', { name: /Auto Router/ })).toBeInTheDocument();
	expect(screen.getByText('Remote', { exact: true })).toBeInTheDocument();
	await user.click(screen.getByRole('menuitemradio', { name: /Remote Model/ }));
	expect(onChange).toHaveBeenCalledWith('openrouter', 'example/model');
});

const catalogue = [
	{ id: 'openai', name: 'OpenAI', kind: 'Model', models: [{ id: 'gpt', name: 'GPT' }, { id: 'mini', name: 'GPT Mini' }] },
	{ id: 'mistral', name: 'Mistral', kind: 'Model', models: [{ id: 'large', name: 'Large' }] },
];
const names = (): (string | null)[] =>
	screen.getAllByRole('menuitemradio').map((item) => item.getAttribute('title'));
const star = (name: string, label: string): HTMLElement =>
	within(screen.getAllByTitle(name)[0].parentElement!).getByRole('button', { name: label });

describe('favourites', () => {
	const picker = (onChange = jest.fn()): React.JSX.Element => (
		<ModelProviderSelect idPrefix="stars" providerGroups={catalogue} providerId="openai" modelId="gpt" onChange={onChange} compactPopover labels={{ label: 'Change model' }} />
	);

	it('lists a starred model first without choosing it, also in the next window', async () => {
		const user = userEvent.setup();
		const onChange = jest.fn();
		const first = render(picker(onChange));
		await user.click(screen.getByRole('button', { name: 'Change model' }));
		expect(names()).toEqual(['GPT', 'GPT Mini', 'Large']);
		await user.click(star('Large', 'Add to favorites'));
		expect(names()).toEqual(['Large', 'GPT', 'GPT Mini', 'Large']);
		expect(onChange).not.toHaveBeenCalled();
		first.unmount();

		render(picker());
		await user.click(screen.getByRole('button', { name: 'Change model' }));
		expect(names()).toEqual(['Large', 'GPT', 'GPT Mini', 'Large']);
		await user.click(star('Large', 'Remove from favorites'));
		expect(names()).toEqual(['GPT', 'GPT Mini', 'Large']);
	});

	it('takes over the stars set in another list since it was opened last', async () => {
		const user = userEvent.setup();
		render(
			<>
				{picker()}
				<ModelProviderSelect idPrefix="other" providerGroups={catalogue} providerId="" modelId="" onChange={jest.fn()} labels={{ label: 'Other model' }} />
			</>
		);
		await user.click(screen.getByRole('button', { name: 'Other model' }));
		await user.click(star('GPT Mini', 'Add to favorites'));
		await user.keyboard('{Escape}');
		await user.click(screen.getByRole('button', { name: 'Change model' }));
		await user.click(star('Large', 'Add to favorites'));
		expect(names()).toEqual(['GPT Mini', 'Large', 'GPT', 'GPT Mini', 'Large']);
	});

	it('hides a star the search does not match and opens with a damaged saved list', async () => {
		const user = userEvent.setup();
		localStorage.setItem('model-favorites', '{broken');
		const damaged = render(picker());
		await user.click(screen.getByRole('button', { name: 'Change model' }));
		expect(names()).toEqual(['GPT', 'GPT Mini', 'Large']);
		await user.click(star('Large', 'Add to favorites'));
		await user.type(screen.getByRole('textbox'), 'openai');
		expect(names()).toEqual(['GPT', 'GPT Mini']);
		expect(screen.queryByText('Favorites')).not.toBeInTheDocument();
		damaged.unmount();
	});
});

it('finds models by their provider and says when none matches', async () => {
	const user = userEvent.setup();
	render(<ModelProviderSelect idPrefix="search" providerGroups={catalogue} providerId="openai" modelId="gpt" onChange={jest.fn()} labels={{ label: 'Change model' }} />);
	await user.click(screen.getByRole('button', { name: 'Change model' }));
	await user.type(screen.getByRole('textbox'), ' MISTRAL ');
	expect(names()).toEqual(['Large']);
	await user.clear(screen.getByRole('textbox'));
	await user.type(screen.getByRole('textbox'), 'nothing like it');
	expect(screen.queryAllByRole('menuitemradio')).toEqual([]);
	expect(screen.getByText('settings.modelServices.noMatchingModels')).toBeInTheDocument();
});

it('keeps coding agents apart from models and opens on the side of the chosen one', async () => {
	const user = userEvent.setup();
	const onChange = jest.fn();
	const groups = [...catalogue, { id: 'codex', name: 'Codex', kind: 'Harness', icon: 'codex.svg', models: [{ id: 'default', name: 'Default' }] }];
	render(<ModelProviderSelect idPrefix="kinds" providerGroups={groups} providerId="codex" modelId="default" onChange={onChange} labels={{ label: 'Change model' }} />);
	await user.click(screen.getByRole('button', { name: 'Change model' }));
	expect(names()).toEqual(['Default']);
	await user.click(screen.getByRole('button', { name: 'Model' }));
	expect(names()).toEqual(['GPT', 'GPT Mini', 'Large']);
	await user.click(screen.getByRole('menuitemradio', { name: /Large/ }));
	expect(onChange).toHaveBeenCalledWith('mistral', 'large');
});

describe('effort', () => {
	it('stays open after a model is picked and sends the level of the slider', async () => {
		const user = userEvent.setup();
		const onEffortChange = jest.fn();
		render(<ModelProviderSelect idPrefix="effort" providerGroups={catalogue} providerId="openai" modelId="gpt" onChange={jest.fn()} labels={{ label: 'Change model' }} effortLevels={['low', 'medium', 'high']} effort="medium" onEffortChange={onEffortChange} />);
		await user.click(screen.getByRole('button', { name: 'Change model' }));
		await user.click(screen.getByRole('menuitemradio', { name: /Large/ }));
		const slider = screen.getByRole('slider', { name: 'Reasoning effort' });
		expect(slider).toHaveValue('2');
		expect(slider).toHaveAttribute('aria-valuetext', 'medium');
		fireEvent.change(slider, { target: { value: '3' } });
		expect(onEffortChange).toHaveBeenLastCalledWith('high');
		fireEvent.change(slider, { target: { value: '0' } });
		expect(onEffortChange).toHaveBeenLastCalledWith(undefined);
		await user.click(screen.getByRole('button', { name: 'low' }));
		expect(onEffortChange).toHaveBeenLastCalledWith('low');
	});

	it('cannot be set for a model without levels', async () => {
		const user = userEvent.setup();
		render(<ModelProviderSelect idPrefix="effort" providerGroups={catalogue} providerId="openai" modelId="gpt" onChange={jest.fn()} labels={{ label: 'Change model' }} onEffortChange={jest.fn()} />);
		await user.click(screen.getByRole('button', { name: 'Change model' }));
		expect(screen.getByText('Effort unavailable for this model')).toBeInTheDocument();
		expect(screen.getByRole('slider', { name: 'Reasoning effort' })).toBeDisabled();
	});
});
