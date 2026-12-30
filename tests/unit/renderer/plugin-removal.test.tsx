import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import PluginPage from '../../../src/renderer/src/pages/settings/pages/plugins/Plugin';

jest.mock('@/contexts/AuthContext', () => ({
	useAuth: () => ({ state: { status: 'signedOut', persistence: 'encrypted' }, localOnly: false }),
}));

const none = async (): Promise<never[]> => [];
const remove = jest.fn();
const plugin = (id: string, name: string): object => ({ id, name, enabled: true, builtIn: false, categories: [], contributes: {} });
let finish: () => void;

function Place(): React.JSX.Element {
	const navigate = useNavigate();
	return (
		<>
			<output data-testid="place">{useLocation().pathname}</output>
			<button type="button" onClick={() => void navigate('/home')}>Close Settings</button>
			<button type="button" onClick={() => void navigate('/settings/plugins/cohere')}>Cohere</button>
		</>
	);
}

const place = (): string | null => screen.getByTestId('place').textContent;

async function startRemoval(): Promise<ReturnType<typeof userEvent.setup>> {
	const user = userEvent.setup();
	render(
		<MemoryRouter initialEntries={['/settings/plugins/ideogram']}>
			<Place />
			<Routes>
				<Route path="/settings/plugins/:pluginId" element={<PluginPage />} />
				<Route path="*" element={null} />
			</Routes>
		</MemoryRouter>
	);
	await user.click(await screen.findByRole('button', { name: 'settings.integrations.plugin.remove' }));
	await user.click(await screen.findByRole('button', { name: 'settings.integrations.confirmRemove' }));
	expect(remove).toHaveBeenCalledWith('ideogram');
	return user;
}

beforeEach(() => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	remove.mockReset().mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
	Object.assign(window, {
		plugins: { list: jest.fn().mockResolvedValue([plugin('ideogram', 'Ideogram'), plugin('cohere', 'Cohere AI')]), getSettings: async () => ({}), remove },
		app: { models: none, mcps: none, vectorDatabases: none, storages: none, themes: none, onThemesChanged: () => () => undefined },
		provider: { getModelProviders: none, list: none },
		services: { list: none },
		apps: { list: none },
		mcp: { registry: async () => ({ servers: [] }) },
		skills: { list: none },
		scripts: { list: none },
	});
});

it('leads to the list once the plugin shown is removed', async () => {
	await startRemoval();
	await act(async () => finish());
	expect(place()).toBe('/settings/plugins');
});

it('does not open Settings again when the plugin is removed after they were closed', async () => {
	const user = await startRemoval();
	await user.click(screen.getByRole('button', { name: 'Close Settings' }));
	await act(async () => finish());
	expect(place()).toBe('/home');
});

it('stays at another plugin opened meanwhile, which can be removed then', async () => {
	const user = await startRemoval();
	await user.click(screen.getByRole('button', { name: 'Cohere' }));
	await act(async () => finish());
	expect(place()).toBe('/settings/plugins/cohere');
	expect(await screen.findByRole('heading', { name: 'Cohere AI' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'settings.integrations.plugin.remove' })).toBeEnabled();
});
