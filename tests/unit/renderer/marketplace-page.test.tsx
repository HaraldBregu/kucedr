import { act, render, screen } from '@testing-library/react';
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { AvailablePlugin } from '../../../src/shared/plugin_types';
import Marketplace from '../../../src/renderer/src/pages/settings/pages/plugins/Marketplace';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const answers: Array<(plugins: AvailablePlugin[]) => void> = [];
const installCatalog = jest.fn();
const offered = ['cohere', 'ideogram'].map((id) => ({ id, title: `Plugin ${id}`, description: '', version: '1.0.0', categories: [], contains: [], update: false }) as unknown as AvailablePlugin);
const install = (): HTMLElement => screen.getByRole('button', { name: 'settings.integrations.installed.install' });

function Place(): React.JSX.Element {
	const navigate = useNavigate();
	return (
		<button type="button" onClick={() => void navigate('/settings/plugins/marketplace/ideogram')}>
			{useLocation().pathname}
		</button>
	);
}

beforeEach(() => {
	answers.length = 0;
	installCatalog.mockReset();
	window.location.hash = '#/settings/plugins/marketplace/cohere';
	Object.defineProperty(window, 'plugins', {
		configurable: true,
		value: { available: () => new Promise((resolve) => answers.push(resolve)), installCatalog },
	});
	render(
		<HashRouter>
			<Place />
			<Routes>
				<Route path="/settings/plugins/marketplace/:pluginId" element={<Marketplace />} />
				<Route path="*" element={null} />
			</Routes>
		</HashRouter>
	);
});

it('leads to the own page of a plugin that is installed and up to date', async () => {
	await act(async () => answers[0]([]));
	expect(screen.getByText('/settings/plugins/cohere')).toBeInTheDocument();
});

it('does not lead back when the answer comes just as another plugin is opened', async () => {
	await act(async () => {
		screen.getByText('/settings/plugins/marketplace/cohere').click();
		answers[0]([]);
	});
	expect(screen.getByText('/settings/plugins/marketplace/ideogram')).toBeInTheDocument();
});

describe('an install', () => {
	let finish: () => void;
	let fail: (reason: Error) => void;

	beforeEach(async () => {
		installCatalog.mockReturnValue(new Promise<void>((resolve, reject) => ((finish = resolve), (fail = reject))));
		await act(async () => answers[0](offered));
		await act(async () => install().click());
		expect(installCatalog).toHaveBeenCalledWith('cohere');
	});

	it('leads to the own page of the plugin when it ends', async () => {
		await act(async () => finish());
		expect(screen.getByText('/settings/plugins/cohere')).toBeInTheDocument();
	});

	it('does not lead there once its page was left, and lets the plugin opened meanwhile be installed', async () => {
		await act(async () => screen.getByText('/settings/plugins/marketplace/cohere').click());
		await act(async () => answers[1](offered));
		await act(async () => finish());
		expect(screen.getByText('/settings/plugins/marketplace/ideogram')).toBeInTheDocument();
		expect(screen.getByRole('heading', { name: 'Plugin ideogram' })).toBeInTheDocument();
		expect(install()).toBeEnabled();
	});

	it('does not say on the page of another plugin that it failed', async () => {
		await act(async () => screen.getByText('/settings/plugins/marketplace/cohere').click());
		await act(async () => answers[1](offered));
		await act(async () => fail(new Error('No space left.')));
		expect(screen.queryByText('No space left.')).not.toBeInTheDocument();
		expect(install()).toBeEnabled();
	});

	it('does not open Settings again after they were closed', async () => {
		await act(async () => void (window.location.hash = '#/home'));
		expect(await screen.findByText('/home')).toBeInTheDocument();
		await act(async () => finish());
		expect(screen.getByText('/home')).toBeInTheDocument();
	});

	it('says why it failed, and can be started again', async () => {
		await act(async () => fail(new Error('No space left.')));
		expect(screen.getByText('No space left.')).toBeInTheDocument();
		expect(install()).toBeEnabled();
	});
});
