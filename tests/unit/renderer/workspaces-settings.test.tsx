import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import WorkspacesPage from '../../../src/renderer/src/pages/settings/pages/workspaces/Page';
import WorkspaceDetailsPage from '../../../src/renderer/src/pages/settings/pages/workspaces/details/Page';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import { SpacesGate } from '../../../src/renderer/src/spaces/Gate';
import type { WorkspaceInfo } from '../../../src/shared/workspaces_types';

jest.mock('../../../src/renderer/src/pages/home/terminal/Shells', () => ({ Shells: ({ children }: { children: unknown }) => children }));

const work: WorkspaceInfo = { id: 'w1', name: 'Work', folder: '/data/work', missing: false, route: 'direct', excluded: ['private'] };
const personal: WorkspaceInfo = { id: 'default', name: 'Personal', folder: '/data/personal', missing: false, route: 'direct' };
const contents = {
	chats: [
		{ id: 'c1', title: 'Budget', archived: false },
		{ id: 'c2', title: '', archived: true },
	],
	tasks: ['Morning mail'],
	bots: ['Ada', 'Bob'],
	browser: true,
	case: false,
};
const calls = {
	contents: jest.fn(),
	remove: jest.fn(),
	pick: jest.fn(),
	pickExcluded: jest.fn(),
	create: jest.fn(),
	setExcluded: jest.fn(),
	setSealed: jest.fn(),
	rename: jest.fn(),
	caseInfo: jest.fn(),
	caseTimestampService: jest.fn(),
	caseTimestampServiceSet: jest.fn(),
	caseTimestamp: jest.fn(),
	caseExport: jest.fn(),
	caseCheck: jest.fn(),
};

function Place(): React.JSX.Element {
	return <p data-testid="place">{useLocation().pathname}</p>;
}

const pages = (
	<>
		<Routes>
			<Route path="/settings/workspaces" element={<WorkspacesPage />} />
			<Route path="/settings/workspaces/:workspaceId" element={<WorkspaceDetailsPage />} />
		</Routes>
		<Place />
	</>
);
const show = (path: string, ...workspaces: WorkspaceInfo[]): ReturnType<typeof userEvent.setup> => {
	render(
		<SpacesContext.Provider value={{ current: 'default', workspaces, select: jest.fn() }}>
			<MemoryRouter initialEntries={[path]}>{pages}</MemoryRouter>
		</SpacesContext.Provider>
	);
	return userEvent.setup();
};
const askDelete = async (user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> => {
	const button = await screen.findByRole('button', { name: 'Delete' });
	await waitFor(() => expect(button).toBeEnabled());
	await user.click(button);
	return screen.findByRole('dialog', { name: 'Delete Work?' });
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(undefined);
	calls.contents.mockResolvedValue(contents);
	calls.remove.mockResolvedValue(null);
	localStorage.clear();
	Object.assign(window, { workspaces: calls, agent: { holdPromptFiles: jest.fn() } });
});

describe('deleting a workspace', () => {
	it('needs its name and keeps the chats unless they are ticked', async () => {
		const user = show('/settings/workspaces/w1', personal, work);
		const dialog = await askDelete(user);
		expect(dialog).toHaveTextContent('BudgetUntitled chat · archived');
		expect(dialog).toHaveTextContent('They will be moved to Personal.');
		expect(dialog).toHaveTextContent('1 scheduled task: Morning mail');
		expect(dialog).toHaveTextContent('2 bots, with their instructions, background tasks, memory and notes on the white board: Ada, Bob');
		expect(dialog).toHaveTextContent('Open terminals, with the programs still running in them');
		expect(dialog).toHaveTextContent('Browser tabs, history, passwords, bookmarks and sign-ins');
		const confirm = within(dialog).getByRole('button', { name: 'Delete workspace' });
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'work{Enter}');
		expect(confirm).toBeDisabled();
		expect(calls.remove).not.toHaveBeenCalled();
		await user.clear(within(dialog).getByLabelText('Type Work to confirm.'));
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'Work');
		await user.click(confirm);
		await waitFor(() => expect(screen.getByTestId('place').textContent).toBe('/settings/workspaces'));
		expect(calls.remove.mock.calls).toEqual([['w1', false]]);
	});

	it('deletes the chats too only when they are ticked, and says so first', async () => {
		const user = show('/settings/workspaces/w1', personal, work);
		const dialog = await askDelete(user);
		await user.click(within(dialog).getByRole('checkbox'));
		expect(dialog).toHaveTextContent("They will be deleted and can't be recovered.");
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'Work{Enter}');
		await waitFor(() => expect(screen.getByTestId('place').textContent).toBe('/settings/workspaces'));
		expect(calls.remove.mock.calls).toEqual([['w1', true]]);
	});

	it.each([
		[false, { p: { text: 'Mine', at: 1 }, c1: { text: 'Unsent', at: 2 } }],
		[true, { p: { text: 'Mine', at: 1 } }],
	])('takes what the window kept of it along, but not what is unsent in chats that stay (chats deleted: %s)', async (deleteChats, drafts) => {
		localStorage.setItem('kucedr-prompt-drafts', JSON.stringify({ p: { text: 'Mine', at: 1 } }));
		localStorage.setItem('kucedr-prompt-drafts@w1', JSON.stringify({ c1: { text: 'Unsent', at: 2 }, never: { text: 'Never sent', at: 3 } }));
		localStorage.setItem('chat-session-id@w1', 'c1');
		localStorage.setItem('chat-session-id@w10', 'other');
		let changed: () => void = () => undefined;
		const list = jest.fn().mockResolvedValue({ current: 'default', workspaces: [personal, work] });
		Object.assign(window, {
			workspaces: { ...calls, list, onChanged: (callback: () => void) => ((changed = callback), () => undefined) },
			agent: { holdPromptFiles: jest.fn(), onOpenSession: () => () => undefined },
		});
		calls.remove.mockImplementation(async () => {
			list.mockResolvedValue({ current: 'default', workspaces: [personal] });
			changed();
			return null;
		});
		render(
			<MemoryRouter initialEntries={['/settings/workspaces/w1']}>
				<SpacesGate>{pages}</SpacesGate>
			</MemoryRouter>
		);
		const user = userEvent.setup();
		const dialog = await askDelete(user);
		if (deleteChats) await user.click(within(dialog).getByRole('checkbox'));
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'Work{Enter}');
		await waitFor(() => expect(screen.getByTestId('place')).toHaveTextContent(/workspaces$/));
		await waitFor(() => expect(Object.keys(localStorage).filter((key) => key.includes('@'))).toEqual(['chat-session-id@w10']));
		expect(JSON.parse(localStorage.getItem('kucedr-prompt-drafts')!)).toEqual(drafts);
	});

	it('offers the evidence of a sealed case first', async () => {
		calls.caseExport.mockResolvedValue('/data/evidence');
		const user = show('/settings/workspaces/w1', personal, { ...work, sealed: true });
		const dialog = await askDelete(user);
		expect(dialog).toHaveTextContent('They will be moved to Personal and leave the case.');
		expect(dialog).toHaveTextContent('Export the evidence first to keep them.');
		await user.click(within(dialog).getByRole('button', { name: 'Export evidence…' }));
		expect(calls.caseExport).toHaveBeenCalledWith('w1');
		expect(calls.remove).not.toHaveBeenCalled();
	});

	it('says that what an earlier case kept goes too', async () => {
		calls.contents.mockResolvedValue({ ...contents, case: true });
		const user = show('/settings/workspaces/w1', personal, work);
		expect(await askDelete(user)).toHaveTextContent('What the sealed case kept before it was turned off');
	});

	it('says what is left in a vector database it could not reach', async () => {
		calls.remove.mockResolvedValue({ index: 'papers', namespace: 'kucedr-w1' });
		const user = show('/settings/workspaces/w1', personal, work);
		const dialog = await askDelete(user);
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'Work{Enter}');
		expect(await screen.findByText(/still in the vector index papers, namespace kucedr-w1/)).toBeInTheDocument();
	});

	it('stays on the page and says why it failed', async () => {
		calls.remove.mockRejectedValue(new Error('A task is running here.'));
		const user = show('/settings/workspaces/w1', personal, work);
		const dialog = await askDelete(user);
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'Work{Enter}');
		expect(await screen.findByText('A task is running here.')).toBeInTheDocument();
		expect(screen.getByTestId('place')).toHaveTextContent('/settings/workspaces/w1');
	});

	it('gives the unsent messages back to it when it failed', async () => {
		calls.remove.mockRejectedValue(new Error('A task is running here.'));
		localStorage.setItem('kucedr-prompt-drafts@w1', JSON.stringify({ c1: { text: 'Unsent', at: 2 } }));
		const user = show('/settings/workspaces/w1', personal, work);
		const dialog = await askDelete(user);
		await user.type(within(dialog).getByLabelText('Type Work to confirm.'), 'Work{Enter}');
		expect(await screen.findByText('A task is running here.')).toBeInTheDocument();
		expect(JSON.parse(localStorage.getItem('kucedr-prompt-drafts@w1')!)).toEqual({ c1: { text: 'Unsent', at: 2 } });
		expect(JSON.parse(localStorage.getItem('kucedr-prompt-drafts') ?? '{}')).toEqual({});
	});

	it('is not offered when what it holds cannot be shown first', async () => {
		calls.contents.mockRejectedValue(new Error('unreadable'));
		show('/settings/workspaces/w1', personal, work);
		await act(async () => undefined);
		expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
	});
});

it('has no delete, no exclusion and no case for Personal', async () => {
	show('/settings/workspaces/default', personal, work);
	await act(async () => undefined);
	expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
	expect(screen.queryByText('Excluded folders')).not.toBeInTheDocument();
	expect(screen.queryByRole('switch', { name: 'Sealed case' })).not.toBeInTheDocument();
});

describe('folders left out of a workspace', () => {
	it('are added to the ones already left out, and taken back one by one', async () => {
		calls.pickExcluded.mockResolvedValue(['old/tax']);
		const user = show('/settings/workspaces/w1', personal, { ...work, excluded: ['private', 'keys'] });
		await user.click(await screen.findByRole('button', { name: 'Exclude folders…' }));
		await waitFor(() => expect(calls.setExcluded).toHaveBeenCalledWith('w1', ['private', 'keys', 'old/tax']));
		expect(calls.pickExcluded).toHaveBeenCalledWith('w1');
		await user.click(screen.getByRole('button', { name: 'Stop excluding private' }));
		expect(calls.setExcluded).toHaveBeenLastCalledWith('w1', ['keys']);
	});

	it('stay as they are when nothing is picked', async () => {
		calls.pickExcluded.mockResolvedValue([]);
		const user = show('/settings/workspaces/w1', personal, work);
		await user.click(await screen.findByRole('button', { name: 'Exclude folders…' }));
		await waitFor(() => expect(calls.pickExcluded).toHaveBeenCalled());
		await act(async () => undefined);
		expect(calls.setExcluded).not.toHaveBeenCalled();
	});

	it('are left out from the start of a new workspace', async () => {
		calls.pick.mockResolvedValue('/data/new');
		calls.pickExcluded.mockResolvedValueOnce(['a', 'b']).mockResolvedValueOnce(['b', 'c']);
		calls.create.mockResolvedValue({ ...work, id: 'w1' });
		const user = show('/settings/workspaces', personal, work);
		await user.click(screen.getByRole('button', { name: 'New workspace…' }));
		const dialog = await screen.findByRole('dialog', { name: 'New workspace' });
		expect(dialog).toHaveTextContent('/data/new');
		await user.click(within(dialog).getByRole('button', { name: 'Exclude folders…' }));
		await within(dialog).findByText('a');
		await user.click(within(dialog).getByRole('button', { name: 'Exclude folders…' }));
		await within(dialog).findByText('c');
		await user.click(within(dialog).getByRole('button', { name: 'Stop excluding a' }));
		expect(calls.create).not.toHaveBeenCalled();
		await user.click(within(dialog).getByRole('button', { name: 'Create workspace' }));
		await waitFor(() => expect(screen.getByTestId('place')).toHaveTextContent('/settings/workspaces/w1'));
		expect(calls.create).toHaveBeenCalledWith(['b', 'c']);
	});
});

it('makes no workspace when the folder picker is closed or the question is left', async () => {
	calls.pick.mockResolvedValueOnce(null).mockResolvedValueOnce('/data/new');
	const user = show('/settings/workspaces', personal);
	await user.click(screen.getByRole('button', { name: 'New workspace…' }));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'New workspace…' }));
	await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
	expect(calls.create).not.toHaveBeenCalled();
	expect(screen.getByTestId('place')).toHaveTextContent('/settings/workspaces');
});

it('tells what does not match in an evidence bundle', async () => {
	calls.caseCheck.mockResolvedValue({ ok: false, problems: ['a.png was changed.', 'log.jsonl is missing.'], files: 2, logEntries: 0 });
	const user = show('/settings/workspaces', personal);
	await user.click(screen.getByRole('button', { name: 'Check a bundle…' }));
	expect(await screen.findByRole('alert')).toHaveTextContent('The bundle does not match: a.png was changed. log.jsonl is missing.');
});

it('shows where the log of a sealed case was changed', async () => {
	calls.caseTimestampService.mockResolvedValue('');
	calls.caseInfo.mockResolvedValue({ log: { ok: false, entries: 9, brokenAt: 4 }, captures: [] });
	show('/settings/workspaces/w1', personal, { ...work, sealed: true });
	expect(await screen.findByText('The chain breaks at entry 4: an entry was removed or changed.')).toBeInTheDocument();
});

it('has the log of a sealed case stamped by the service typed', async () => {
	calls.caseTimestampService.mockResolvedValue('https://old.example');
	calls.caseInfo.mockResolvedValue({ log: { ok: true, entries: 9 }, captures: [] });
	calls.caseTimestamp.mockRejectedValueOnce(new Error('The service did not answer.')).mockResolvedValue({ digest: '0123456789abcdef0123' });
	const user = show('/settings/workspaces/w1', personal, { ...work, sealed: true });
	const service = await screen.findByRole('textbox', { name: 'Timestamp service address' });
	await waitFor(() => expect(service).toHaveValue('https://old.example'));
	await user.clear(service);
	await user.type(service, 'https://stamp.example');
	await user.click(screen.getByRole('button', { name: 'Timestamp the log' }));
	expect(await screen.findByText('The service did not answer.')).toBeInTheDocument();
	expect(calls.caseTimestampServiceSet).toHaveBeenLastCalledWith('w1', 'https://stamp.example');
	await user.click(screen.getByRole('button', { name: 'Timestamp the log' }));
	expect(await screen.findByText(/^Timestamp received for digest 0123456789abcdef…/)).toBeInTheDocument();
	expect(calls.caseTimestamp.mock.calls).toEqual([['w1'], ['w1']]);
});

it('is renamed only to a name of its own', async () => {
	const user = show('/settings/workspaces/w1', personal, work);
	const name = await screen.findByRole('textbox', { name: 'Workspace name' });
	const save = within(name.closest('form')!).getByRole('button', { name: 'Save' });
	expect(save).toBeDisabled();
	await user.clear(name);
	expect(save).toBeDisabled();
	await user.type(name, 'Office{Enter}');
	expect(calls.rename.mock.calls).toEqual([['w1', 'Office']]);
});
