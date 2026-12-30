import { act, render, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/react';
import { TextEditor } from '@/components/text-editor';
import { unescapeMarkdown } from '../../../src/renderer/src/lib/unescape';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../node_modules/@tiptap/markdown/node_modules/marked', () => jest.requireActual('../../../node_modules/@tiptap/markdown/node_modules/marked/lib/marked.umd.js'));

beforeAll(() => Object.defineProperty(window, 'ClipboardEvent', { configurable: true, value: Event }));

let editor: Editor;
let value: string;
const sent = (): string => unescapeMarkdown(value).trim();

async function open(start = ''): Promise<void> {
	value = start;
	render(<TextEditor value={start} onValueChange={(next) => (value = next)} onEditorReady={(made) => (editor = made)} />);
	await waitFor(() => expect(editor?.view.dom.isConnected).toBe(true));
}

function type(text: string): void {
	act(() => {
		for (const character of text) {
			const { from, to } = editor.state.selection;
			const taken = editor.view.someProp('handleTextInput', (handle) => handle(editor.view, from, to, character, () => editor.state.tr.insertText(character)));
			if (!taken) editor.view.dispatch(editor.state.tr.insertText(character));
		}
	});
}

function paste(data: Record<string, string>): void {
	const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
		clipboardData: { getData: (kind: string) => data[kind] ?? '', files: [], items: [], types: Object.keys(data) },
	});
	act(() => void editor.view.dom.dispatchEvent(event));
}

it.each([
	'check foo.py and readme.md now',
	'write to me@example.com or see example.com/a_b_c today',
	'the method __init__ and 2 * 3 * 4 stay',
	'a <b>tag</b> & C:\\Users\\me',
])('sends what was typed: %s', async (text) => {
	await open();
	type(text);
	expect(sent()).toBe(text);
});

it('shows a word typed between stars as bold, and sends no mark of the editor for the spaces before it', async () => {
	await open();
	type('    **bold** word');
	expect(editor.view.dom.querySelector('strong')?.textContent).toBe('bold');
	expect(sent()).toBe('**bold** word');
});

it.each([
	['lines with their indentation', 'def run():\n    if a_b:\n        return "x"\n\n\nrun()'],
	['one line each', 'one\ntwo\nthree'],
	['a file name', 'see main.py:12'],
])('sends pasted text as it is: %s', async (_name, text) => {
	await open();
	paste({ 'text/plain': text });
	expect(sent()).toBe(text);
});

it('keeps the rows and columns of a pasted table', async () => {
	await open();
	paste({ 'text/plain': 'a\tb\n1\t2', 'text/html': '<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>' });
	expect(sent()).toBe('a\tb\n1\t2');
});

it('shows a draft again with its lines, and sends it unchanged', async () => {
	await open();
	paste({ 'text/plain': '- one\n    two\n\n\n# three' });
	const draft = value;
	const first = sent();
	await open(draft);
	type('!');
	expect(sent()).toBe(`${first}!`);
});
