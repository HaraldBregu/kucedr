import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, matchRoutes } from 'react-router-dom';
import { router } from '../../../src/renderer/src/router';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../src/renderer/src/pages/home/Page', () => ({ __esModule: true, default: () => null }));

it('leads from a notification of a coding agent to the page whose sidebar lists what waits', () => {
	const { route } = matchRoutes(router.routes, '/activity')!.at(-1)!;
	render(
		<MemoryRouter initialEntries={['/activity']}>
			<Routes>
				<Route path="/activity" element={(route as { element?: React.ReactNode }).element} />
				<Route path="/home" element={<p>Home</p>} />
			</Routes>
		</MemoryRouter>
	);
	expect(screen.getByText('Home')).toBeInTheDocument();
});
