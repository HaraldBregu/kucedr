import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { WorkspaceViewer } from '../../../src/renderer/src/pages/workspace/Viewer';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string, fallback?: string): string => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('react-markdown', () => ({ defaultUrlTransform: (url: string) => url }));
jest.mock('@/components/prompt-kit/markdown', () => ({ Markdown: () => null }));
jest.mock('@/pages/home/components/markdown', () => ({ markdownComponents: {} }));
jest.mock('../../../src/renderer/src/pages/workspace/Actions', () => ({ WorkspaceViewActions: () => null }));

const reader = { theme: 'system', font: 'system', headingFont: 'body', size: 13 } as const;
const agent = { readWorkspaceFile: jest.fn(), writeWorkspaceFile: jest.fn(), importWorkspaceAsset: jest.fn(), onWorkspaceChanged: () => () => undefined };

async function open(content: string, name = 'day.md'): Promise<EditorView> {
	agent.readWorkspaceFile.mockResolvedValue(content);
	const { container } = render(<WorkspaceViewer file={{ type: 'file', name, path: name }} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
	if (name.endsWith('.md')) fireEvent.click(await screen.findByRole('button', { name: 'Raw' }));
	await waitFor(() => expect(container.querySelector('.cm-content')).not.toBeNull());
	return EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-content')!)!;
}

const find = (query: string): void => {
	if (!screen.queryByRole('textbox', { name: 'Find in file' })) fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
	fireEvent.change(screen.getByRole('textbox', { name: 'Find in file' }), { target: { value: query } });
};

const picked = ({ state }: EditorView): [string, number] => [state.sliceDoc(state.selection.main.from, state.selection.main.to), state.selection.main.from];

beforeAll(() => {
	Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
	Range.prototype.getBoundingClientRect = () => new DOMRect();
});

beforeEach(() => {
	localStorage.clear();
	agent.writeWorkspaceFile.mockReset().mockResolvedValue(undefined);
	agent.importWorkspaceAsset.mockReset();
	Object.assign(window, { agent, app: { onShortcut: () => () => undefined } });
});

it('stays on the first match while its word is typed, and goes on only when asked', async () => {
	const view = await open('one\nplan a\nplan b\nplan c', 'list.txt');
	find('p');
	find('pl');
	find('plan');
	expect(picked(view)).toEqual(['plan', 4]);
	fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
	expect(picked(view)).toEqual(['plan', 11]);
	fireEvent.click(screen.getByRole('button', { name: 'Previous match' }));
	expect(picked(view)).toEqual(['plan', 4]);
});

it('finds and replaces texts as they are typed, Windows paths included', async () => {
	const view = await open('C:\\new\\temp\nC:\\new\\temp');
	find('\\new\\temp');
	expect(picked(view)).toEqual(['\\new\\temp', 2]);
	fireEvent.click(screen.getByRole('button', { name: 'Toggle replace' }));
	fireEvent.change(screen.getByRole('textbox', { name: 'Replace with' }), { target: { value: '\\next\\$&' } });
	fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
	expect(view.state.doc.toString()).toBe('C:\\next\\$&\nC:\\new\\temp');
	fireEvent.click(screen.getByRole('button', { name: 'Replace all' }));
	expect(view.state.doc.toString()).toBe('C:\\next\\$&\nC:\\next\\$&');
});

it('puts in a pasted picture whose name has square brackets so that it shows', async () => {
	agent.importWorkspaceAsset.mockResolvedValue('assets/shot.png');
	const view = await open('Text');
	const file = Object.assign(new File(['x'], 'shot [draft].png'), { arrayBuffer: async () => new ArrayBuffer(1) });
	fireEvent.paste(view.contentDOM, { clipboardData: { files: [file], getData: () => '', types: ['Files'] } });
	await act(async () => undefined);
	await waitFor(() => expect(view.state.doc.toString()).toBe('![shot draft](assets/shot.png)Text'));
});

it('leaves the find keys to a terminal', async () => {
	await open('one', 'list.txt');
	const terminal = document.body.appendChild(document.createElement('div'));
	terminal.className = 'xterm';
	const input = terminal.appendChild(document.createElement('textarea'));
	const press = new KeyboardEvent('keydown', { key: 'f', metaKey: true, bubbles: true, cancelable: true });
	try {
		act(() => void input.dispatchEvent(press));
		expect(press.defaultPrevented).toBe(false);
		expect(screen.queryByRole('textbox', { name: 'Find in file' })).not.toBeInTheDocument();
	} finally {
		terminal.remove();
	}
	fireEvent.keyDown(document.body, { key: 'f', metaKey: true });
	expect(screen.getByRole('textbox', { name: 'Find in file' })).toBeInTheDocument();
});
