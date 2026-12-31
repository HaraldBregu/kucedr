import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import BoardSettingsPage from '../../../src/renderer/src/pages/settings/pages/board/Page';
import type { BoardNote } from '../../../src/shared/board';

const bots = { board: jest.fn(), list: jest.fn(), unpost: jest.fn() };
const note = (id: string, values: Partial<BoardNote> = {}): BoardNote => ({ id, workspace: 'default', from: 'main', text: `Note ${id}`, at: '2026-12-29T10:00:00.000Z', bots: ['ada'], chain: ['main'], reads: {}, ...values });
const show = (): ReturnType<typeof render> =>
	render(
		<MemoryRouter>
			<BoardSettingsPage />
		</MemoryRouter>
	);
const row = (text: string): HTMLElement => screen.getByText(text).closest<HTMLElement>('[class*="grid"]')!;

beforeAll(async () => {
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	for (const call of Object.values(bots)) call.mockReset();
	bots.list.mockResolvedValue([{ id: 'ada', name: 'Ada' }, { id: 'bob', name: 'Bob' }]);
	bots.unpost.mockResolvedValue(undefined);
	Object.assign(window, { bots });
});

afterEach(() => jest.useRealTimers());

it('shows who left a note and what each bot named on it did', async () => {
	bots.board.mockResolvedValue([
		note('1', {
			from: 'bob',
			bots: ['ada', 'gone', 'bob'],
			reads: {
				ada: { state: 'done', at: '2026-12-29T10:01:00.000Z', why: 'It is my work.', report: 'The invoice is sent.' },
				gone: { state: 'skipped', at: '2026-12-29T10:01:00.000Z', why: 'Not for me.' },
			},
		}),
	]);
	show();
	await screen.findByText('Note 1');
	expect(screen.getByText(`Written by Bob, ${new Date('2026-12-29T10:00:00.000Z').toLocaleString()}`)).toBeInTheDocument();
	expect(row('@Ada')).toHaveTextContent('@AdaThe invoice is sent.Done');
	expect(row('@Deleted bot')).toHaveTextContent('@Deleted botNot for me.Skipped');
	expect(row('@Bob')).toHaveTextContent(/^@BobWaiting$/);
});

it('deletes the note picked and no other', async () => {
	const user = userEvent.setup();
	bots.board.mockResolvedValue([note('1'), note('2')]);
	show();
	await screen.findByText('Note 2');
	expect(screen.getAllByText(/^Written by Main assistant, /)).toHaveLength(2);
	bots.board.mockResolvedValue([note('1')]);
	await user.click(within(row('Note 2')).getByRole('button', { name: 'Delete note' }));
	await waitFor(() => expect(screen.queryByText('Note 2')).not.toBeInTheDocument());
	expect(bots.unpost.mock.calls).toEqual([['2']]);
	expect(screen.getByText('Note 1')).toBeInTheDocument();
});

it('follows the bots while it is open, and keeps the notes when one read fails', async () => {
	jest.useFakeTimers();
	bots.board.mockResolvedValue([note('1')]);
	const { unmount } = show();
	await act(async () => undefined);
	expect(row('@Ada')).toHaveTextContent('@AdaWaiting');
	bots.board.mockRejectedValueOnce(new Error('busy'));
	await act(() => jest.advanceTimersByTimeAsync(5000));
	expect(row('@Ada')).toHaveTextContent('@AdaWaiting');
	bots.board.mockResolvedValue([note('1', { reads: { ada: { state: 'working', at: '2026-12-29T10:01:00.000Z' } } })]);
	await act(() => jest.advanceTimersByTimeAsync(5000));
	expect(row('@Ada')).toHaveTextContent('@AdaWorking');
	unmount();
	bots.board.mockClear();
	await jest.advanceTimersByTimeAsync(20_000);
	expect(bots.board).not.toHaveBeenCalled();
});

it('says that the board is empty', async () => {
	bots.board.mockResolvedValue([]);
	show();
	expect(await screen.findByText('No notes yet')).toBeInTheDocument();
});
