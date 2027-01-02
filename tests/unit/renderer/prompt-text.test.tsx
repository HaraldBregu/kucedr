import { act, render, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/react';
import { TextEditor } from '@/components/text-editor';
import { escapeMarkdown } from '../../../src/renderer/src/lib/escape';
import { unescapeMarkdown } from '../../../src/renderer/src/lib/unescape';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../node_modules/@tiptap/markdown/node_modules/marked', () => jest.requireActual('../../../node_modules/@tiptap/markdown/node_modules/marked/lib/marked.umd.js'));

beforeAll(() => {
	Object.defineProperty(window, 'ClipboardEvent', { configurable: true, value: Event });
	Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
	Range.prototype.getBoundingClientRect = () => new DOMRect();
});

beforeEach(() => onSubmit.mockReset());

const onSubmit = jest.fn();
let editor: Editor;
let value: string;
const sent = (): string => unescapeMarkdown(value).trim();

async function open(start = ''): Promise<void> {
	value = start;
	render(<TextEditor value={start} onValueChange={(next) => (value = next)} onEditorReady={(made) => (editor = made)} onSubmit={onSubmit} />);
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

it('puts a dropped table where it is dropped, with its rows and columns', async () => {
	await open();
	type('one two');
	jest.spyOn(editor.view, 'posAtCoords').mockReturnValue({ pos: 5, inside: 0 });
	const data: Record<string, string> = { 'text/plain': 'a\tb\n1\t2 ', 'text/html': '<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>' };
	const drop = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), { dataTransfer: { getData: (kind: string) => data[kind] ?? '', files: [], types: Object.keys(data) } });
	act(() => void editor.view.dom.dispatchEvent(drop));
	expect(drop.defaultPrevented).toBe(true);
	expect(sent()).toBe('one a\tb\n1\t2 two');
});

it('takes a word copied from VS Code as text, and its lines as a code block', async () => {
	await open();
	type('see ');
	paste({ 'text/plain': 'foo_bar', 'text/html': '<div><span>foo_bar</span></div>', 'vscode-editor-data': '{"mode":"python"}' });
	expect(sent()).toBe('see foo_bar');
	expect(editor.view.dom.querySelector('pre')).toBeNull();
	await open();
	paste({ 'text/plain': 'if a:\n    b()', 'text/html': '<div>if a:</div><div>b()</div>', 'vscode-editor-data': '{"mode":"python"}' });
	expect(sent()).toBe('```python\nif a:\n    b()\n```');
});

it.each(['  - one\n- two', '  # one\n\ntwo', '    one\n- two'])('keeps the indentation of the first line of a chat text that is shown again: %j', async (text) => {
	const { rerender } = render(<TextEditor value="" onValueChange={(next) => (value = next)} onEditorReady={(made) => (editor = made)} />);
	await waitFor(() => expect(editor?.view.dom.isConnected).toBe(true));
	rerender(<TextEditor value={escapeMarkdown(text)} onValueChange={(next) => (value = next)} />);
	type('!');
	expect(unescapeMarkdown(value).trimEnd()).toBe(`${text}!`);
});

it('sends once while Enter is held down', async () => {
	await open();
	type('go');
	const press = (init: KeyboardEventInit): KeyboardEvent => {
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init });
		act(() => void editor.view.dom.dispatchEvent(event));
		return event;
	};
	press({});
	expect(press({ repeat: true }).defaultPrevented).toBe(true);
	press({ repeat: true });
	expect(onSubmit).toHaveBeenCalledTimes(1);
	expect(sent()).toBe('go');
	press({});
	expect(onSubmit).toHaveBeenCalledTimes(2);
	press({ shiftKey: true });
	expect(onSubmit).toHaveBeenCalledTimes(2);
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
