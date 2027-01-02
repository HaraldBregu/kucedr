import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes, useLocation, type Location } from 'react-router-dom';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { ShellsContext } from '../../../src/renderer/src/pages/home/terminal/context';
import { Layout } from '../../../src/renderer/src/pages/settings/Layout';

function Place(): React.JSX.Element {
	const { pathname, state } = useLocation();
	return <output data-testid="place">{`${pathname} ${JSON.stringify(state)}`}</output>;
}

async function close(pathname: string, sessionId: string): Promise<string | null> {
	const background: Location = { pathname, search: '', hash: '', key: 'entry-1', state: null };
	render(
		<ShellsContext.Provider value={{ open: true, setOpen: jest.fn(), start: jest.fn(), add: jest.fn(), menu: jest.fn() }}>
			<ChatSessionContext.Provider value={{ sessionId, setSessionId: jest.fn() }}>
				<MemoryRouter initialEntries={['/settings/general']}>
					<Routes>
						<Route element={<Outlet context={background} />}>
							<Route path="/settings" element={<Layout />}>
								<Route path="*" element={<p>General</p>} />
							</Route>
						</Route>
						<Route path="*" element={<Place />} />
					</Routes>
				</MemoryRouter>
			</ChatSessionContext.Provider>
		</ShellsContext.Provider>
	);
	await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
	return screen.getByTestId('place').textContent;
}

beforeEach(() => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
});

describe('closing Settings', () => {
	it.each(['/bots/ada/first', '/home', '/library'])('leads back to the page behind it, as it was left: %s', async (pathname) => {
		expect(await close(pathname, 'first')).toBe(`${pathname} {"terminal":true,"place":"entry-1"}`);
	});

	it('shows the next chat when the one of a bot was archived behind it', async () => {
		expect(await close('/bots/ada/first', 'next')).toBe('/home {"terminal":true,"place":"entry-1"}');
	});
});
