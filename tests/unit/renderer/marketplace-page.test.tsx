import { act, render, screen } from '@testing-library/react';
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { AvailablePlugin } from '../../../src/shared/plugin_types';
import Marketplace from '../../../src/renderer/src/pages/settings/pages/plugins/Marketplace';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const answers: Array<(plugins: AvailablePlugin[]) => void> = [];
let go: (route: string) => void;

function Place(): React.JSX.Element {
	go = useNavigate();
	return <p data-testid="place">{useLocation().pathname}</p>;
}

beforeEach(() => {
	answers.length = 0;
	window.location.hash = '#/settings/plugins/marketplace/cohere';
	Object.defineProperty(window, 'plugins', {
		configurable: true,
		value: { available: () => new Promise((resolve) => answers.push(resolve)) },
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
	expect(screen.getByTestId('place')).toHaveTextContent('/settings/plugins/cohere');
});

it('does not lead back when the answer comes just as another plugin is opened', async () => {
	await act(async () => {
		go('/settings/plugins/marketplace/ideogram');
		answers[0]([]);
	});
	expect(screen.getByTestId('place')).toHaveTextContent('/settings/plugins/marketplace/ideogram');
});
