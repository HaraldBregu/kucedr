import { useLayoutEffect } from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { active } from '../../../src/renderer/src/spaces/active';
import { useSpaces } from '../../../src/renderer/src/spaces/context';
import { SpacesGate } from '../../../src/renderer/src/spaces/Gate';

jest.mock('../../../src/renderer/src/pages/home/terminal/Shells', () => ({ Shells: ({ children }: { children: unknown }) => children }));

const list = jest.fn();
const kill = jest.fn();
const start = jest.fn();
const setSessionModel = jest.fn();
const holdPromptFiles = jest.fn();
let changed: () => void;
let openSession: (chat: { sessionId: string; workspaceId: string }) => void;
let place: ReturnType<typeof useLocation>;

const spaces = (...ids: string[]) => ({ current: 'work', workspaces: ids.map((id) => ({ id })) });
const keep = (key: string, value: unknown): void => localStorage.setItem(key, JSON.stringify(value));
const Page = (): React.JSX.Element => {
	const location = useLocation();
	useLayoutEffect(() => {
		place = location;
	});
	return <p>{useSpaces().current}</p>;
};
const show = async (): Promise<ReturnType<typeof render>> => {
	const view = render(
		<MemoryRouter>
			<SpacesGate>
				<Page />
			</SpacesGate>
		</MemoryRouter>
	);
	await screen.findByText('work');
	return view;
};

beforeEach(() => {
	localStorage.clear();
	for (const call of [list, kill, start, setSessionModel, holdPromptFiles]) call.mockReset().mockResolvedValue(undefined);
	list.mockResolvedValue(spaces('default', 'work', 'gone'));
	Object.assign(window, {
		workspaces: { list, select: jest.fn(), onChanged: (callback: () => void) => ((changed = callback), () => undefined) },
		bots: { start },
		terminalAPI: { kill },
		agent: { onOpenSession: (callback: typeof openSession) => ((openSession = callback), () => undefined), setSessionModel, holdPromptFiles },
	});
});

afterEach(() => (active.id = 'default'));

it('forgets what the windows kept for a workspace once it is deleted, and nothing of the others', async () => {
	localStorage.setItem('chat-session-id@work', 'open');
	keep('terminal-drawer@gone', { groups: ['one', 'two'], layouts: { two: { down: false, size: 0.5, first: 'two', second: 'three' } } });
	keep('kucedr-prompt-drafts@gone', { a: { text: 'Secret plan', at: 1 } });
	keep('kucedr-prompt-attachments@gone', { a: [{ path: '/tmp/gone.pdf' }] });
	keep('kucedr-prompt-attachments@work', { b: [{ path: '/tmp/kept.pdf' }] });
	keep('kucedr-prompt-drafts@work', { b: { text: 'Kept', at: 1 } });
	keep('terminal-drawer', { groups: ['mine'], layouts: {} });
	await show();
	expect(Object.keys(localStorage)).toHaveLength(7);

	list.mockResolvedValue(spaces('default', 'work'));
	await act(async () => changed());
	expect(kill.mock.calls).toEqual([[{ id: 'one' }], [{ id: 'two' }], [{ id: 'three' }]]);
	expect(Object.keys(localStorage).sort()).toEqual(['chat-session-id@work', 'kucedr-prompt-attachments@work', 'kucedr-prompt-drafts@work', 'terminal-drawer']);
	expect(holdPromptFiles).toHaveBeenLastCalledWith({ b: ['/tmp/kept.pdf'] }, {});
});

it('names the workspace of a chat opened from outside, so that no terminal left open there covers it', async () => {
	await show();
	act(() => openSession({ sessionId: 'far', workspaceId: 'gone' }));
	expect(place).toMatchObject({ pathname: '/home', state: { workspace: 'gone' } });
	expect(localStorage.getItem('chat-session-id@gone')).toBe('far');
	expect(window.workspaces.select).toHaveBeenCalledWith('gone');
});

it('gives the open chat that was never sent back to its bot and its coding agent after a restart, while something waits in its prompt', async () => {
	localStorage.setItem('chat-session-id@work', 'unsent');
	keep('unsent-bot-chats@work', { unsent: { bot: 'ada', harness: { id: 'claude' } } });
	const first = await show();
	expect(start).not.toHaveBeenCalled();
	first.unmount();

	keep('kucedr-prompt-drafts@work', { unsent: { text: 'Look at the', at: 1 } });
	await show();
	expect(start.mock.calls).toEqual([['ada', 'unsent']]);
	expect(setSessionModel.mock.calls).toEqual([['unsent', { harness: { id: 'claude' } }]]);
});
