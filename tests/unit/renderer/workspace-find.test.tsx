import { act, fireEvent, render, screen } from '@testing-library/react';
import { utils, write } from 'xlsx';
import { WorkspaceViewer } from '../../../src/renderer/src/pages/workspace/Viewer';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string, fallback?: string): string => fallback ?? key }),
}));

jest.mock('react-markdown', () => ({ defaultUrlTransform: (url: string) => url }));
jest.mock('@/components/prompt-kit/markdown', () => ({ Markdown: () => null }));
jest.mock('@/pages/home/components/markdown', () => ({ markdownComponents: {} }));

jest.mock('../../../src/renderer/src/pages/workspace/Actions', () => ({
	WorkspaceViewActions: () => null,
}));

const readWorkspaceAsset = jest.fn();
const scrollIntoView = jest.fn();
const reader = { theme: 'system', font: 'system', headingFont: 'body', size: 13 } as const;

function workbook(): ArrayBuffer {
	const book = utils.book_new();
	utils.book_append_sheet(book, utils.aoa_to_sheet([['Name', 'City'], ['Ada', 'Turin'], ['Bob', 'Milan']]), 'First');
	utils.book_append_sheet(book, utils.aoa_to_sheet([['Item'], ['Pear'], ['Turin office']]), 'Second');
	return write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

async function search(query: string): Promise<void> {
	fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
	fireEvent.change(await screen.findByRole('textbox', { name: 'Find in file' }), { target: { value: query } });
}

beforeEach(() => {
	jest.resetAllMocks();
	localStorage.clear();
	Element.prototype.scrollIntoView = scrollIntoView;
	Object.defineProperty(window, 'agent', { configurable: true, value: { readWorkspaceAsset } });
	Object.defineProperty(window, 'app', { configurable: true, value: { onShortcut: () => () => undefined } });
	readWorkspaceAsset.mockResolvedValue({ data: workbook() });
	render(<WorkspaceViewer file={{ type: 'file', name: 'book.xlsx', path: 'book.xlsx' }} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
});

it('finds a value that is in a cell of the open spreadsheet', async () => {
	const cell = await screen.findByRole('cell', { name: 'Milan' });
	await search('milan');

	expect(await screen.findByText('1 match')).toBeInTheDocument();
	expect(screen.queryByText('No results')).not.toBeInTheDocument();
	expect(cell).toHaveAttribute('aria-current', 'true');
	expect(scrollIntoView.mock.contexts).toContain(cell);

	fireEvent.change(screen.getByRole('textbox', { name: 'Find in file' }), { target: { value: 'venice' } });
	expect(await screen.findByText('No results')).toBeInTheDocument();
	expect(cell).not.toHaveAttribute('aria-current');
});

it('counts the matches of every sheet and steps through them', async () => {
	await screen.findByRole('cell', { name: 'Turin' });
	await search('turin');

	expect(await screen.findByText('2 matches')).toBeInTheDocument();
	expect(screen.getByRole('cell', { name: 'Turin' })).toHaveAttribute('aria-current', 'true');

	fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
	expect(await screen.findByRole('cell', { name: 'Turin office' })).toHaveAttribute('aria-current', 'true');
	expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute('aria-selected', 'true');
	expect(screen.getByText('2 matches')).toBeInTheDocument();

	fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
	expect(await screen.findByRole('cell', { name: 'Turin' })).toHaveAttribute('aria-current', 'true');

	fireEvent.click(screen.getByRole('button', { name: 'Previous match' }));
	expect(await screen.findByRole('cell', { name: 'Turin office' })).toHaveAttribute('aria-current', 'true');
});

it('reports no count for a spreadsheet that is not loaded yet', async () => {
	let finish: (asset: { data: ArrayBuffer }) => void = () => undefined;
	readWorkspaceAsset.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
	render(<WorkspaceViewer file={{ type: 'file', name: 'late.xlsx', path: 'late.xlsx' }} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
	await act(async () => { await Promise.resolve(); });
	fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
	const fields = await screen.findAllByRole('textbox', { name: 'Find in file' });
	fireEvent.change(fields[fields.length - 1], { target: { value: 'milan' } });

	expect(screen.queryByText('No results')).not.toBeInTheDocument();
	await act(async () => { finish({ data: workbook() }); });
	expect(await screen.findByText('1 match')).toBeInTheDocument();
});
