import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { active } from '../../../src/renderer/src/spaces/active';
import { useSpaces } from '../../../src/renderer/src/spaces/context';
import { SpacesGate } from '../../../src/renderer/src/spaces/Gate';

jest.mock('../../../src/renderer/src/pages/home/terminal/Shells', () => ({ Shells: ({ children }: { children: unknown }) => children }));

const workspaces = { list: jest.fn(), select: jest.fn(), onChanged: jest.fn() };
let changed: () => void;
let open: (value: { sessionId: string; workspaceId: string }) => void;
const opened = jest.fn();

function Page(): React.JSX.Element {
	const { current } = useSpaces();
	const { pathname } = useLocation();
	const [first] = useState(current);
	useEffect(() => void opened(first), [first]);
	return <p>{`${current} at ${pathname}`}</p>;
}
const show = (): ReturnType<typeof render> =>
	render(
		<MemoryRouter initialEntries={['/settings/general']}>
			<SpacesGate>
				<Page />
			</SpacesGate>
		</MemoryRouter>
	);

beforeEach(() => {
	localStorage.clear();
	active.id = 'default';
	opened.mockReset();
	for (const call of Object.values(workspaces)) call.mockReset();
	workspaces.list.mockResolvedValue({ current: 'work', workspaces: [] });
	workspaces.select.mockResolvedValue(undefined);
	workspaces.onChanged.mockImplementation((callback: () => void) => ((changed = callback), () => undefined));
	Object.assign(window, { workspaces, agent: { onOpenSession: (callback: typeof open) => ((open = callback), () => undefined) } });
});

afterEach(() => (active.id = 'default'));

it('shows nothing before it knows which workspace is open', async () => {
	const { container } = show();
	expect(container).toBeEmptyDOMElement();
	expect(await screen.findByText('work at /settings/general')).toBeInTheDocument();
	expect(active.id).toBe('work');
});

it('starts every page again when the workspace changes, so none keeps what it showed of the last one', async () => {
	show();
	await screen.findByText('work at /settings/general');
	await act(async () => changed());
	expect(opened.mock.calls).toEqual([['work']]);
	workspaces.list.mockResolvedValue({ current: 'home', workspaces: [] });
	await act(async () => changed());
	expect(opened.mock.calls).toEqual([['work'], ['home']]);
	expect(active.id).toBe('home');
});

it('stays in its workspace when the list cannot be read again', async () => {
	show();
	await screen.findByText('work at /settings/general');
	workspaces.list.mockRejectedValue(new Error('busy'));
	await act(async () => changed());
	expect(screen.getByText('work at /settings/general')).toBeInTheDocument();
});

it('opens a chat of another workspace there', async () => {
	show();
	await screen.findByText('work at /settings/general');
	await act(async () => open({ sessionId: 'mine', workspaceId: 'work' }));
	expect(workspaces.select).not.toHaveBeenCalled();
	const shown = localStorage.getItem('chat-session-id@work');
	await act(async () => open({ sessionId: 'theirs', workspaceId: 'home' }));
	expect(workspaces.select.mock.calls).toEqual([['home']]);
	expect(localStorage.getItem('chat-session-id@home')).toBe('theirs');
	expect(localStorage.getItem('chat-session-id@work')).toBe(shown);
	expect(screen.getByText('work at /home')).toBeInTheDocument();
});
