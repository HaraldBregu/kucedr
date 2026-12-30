import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/react';
import type { CodeMirrorEditorHandle } from '../../../src/renderer/src/pages/workspace/Editor';
import { WorkspaceMarkdownEditor } from '../../../src/renderer/src/pages/workspace/MarkdownEditor';
import { rawOnly } from '../../../src/renderer/src/pages/workspace/Raw';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));
jest.mock('../../../node_modules/@tiptap/markdown/node_modules/marked', () => jest.requireActual('../../../node_modules/@tiptap/markdown/node_modules/marked/lib/marked.umd.js'));
jest.mock('@/hooks/use-plugin-scripts', () => ({ usePluginScripts: () => ({ byFence: new Map() }) }));
jest.mock('../../../src/renderer/src/pages/workspace/Toolbar', () => ({ WorkspaceToolbar: () => null }));
jest.mock('../../../src/renderer/src/pages/workspace/Outline', () => ({ WorkspaceOutline: () => null }));

let editor: Editor;
let finder: Pick<CodeMirrorEditorHandle, 'find' | 'replace' | 'clearSearch'> | null;
const onChange = jest.fn();
const onLossy = jest.fn();
const text = (): HTMLElement => screen.getByRole('textbox');
const saved = (): string => (onChange.mock.lastCall![0] as () => string)();
const editable = (markdown: string): boolean => !rawOnly(markdown) && onLossy.mock.calls.length === 0;

async function open(markdown: string): Promise<void> {
	cleanup();
	onChange.mockReset();
	onLossy.mockReset();
	render(
		<WorkspaceMarkdownEditor
			ref={(handle) => void (finder = handle)}
			toolbarTarget={null}
			path="day.md"
			value={markdown}
			onChange={onChange}
			onSave={jest.fn()}
			onLossy={onLossy}
			onError={jest.fn()}
			onOpenLink={jest.fn()}
			onFind={jest.fn()}
			onMatchCount={jest.fn()}
			wide={false}
			onWideChange={jest.fn()}
		/>
	);
	const made = (await screen.findByRole('textbox')) as HTMLElement & { editor: Editor };
	await waitFor(() => expect(made.editor).toBeDefined());
	await act(async () => undefined);
	editor = made.editor;
}

const add = (...lines: string[]): Promise<void> =>
	act(async () => void editor.commands.insertContentAt(editor.state.doc.content.size, lines.map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }))));

function type(words: string): void {
	act(() => {
		for (const character of words) editor.view.dispatch(editor.state.tr.insertText(character));
	});
}

it.each([
	['underline', '<u>a **b**</u> c', '<u>a **b**</u> c'],
	['a line break in a table cell', '| a |\n| --- |\n| one<br>two |', '\n| a          |\n| ---------- |\n| one<br>two |\n'],
	['code in a list', '- one\n\n  ```js\n  if (a) {\n    b\n  }\n  ```\n- two', '- one\n  ```js\n  if (a) {\n    b\n  }\n  ```\n- two'],
	['a list that starts with code', '- ```\n  code\n  ```', '- \n  ```\n  code\n  ```'],
	['a quoted list that starts with code', '> - ```\n>   a\n>   ```', '> - \n>   ```\n>   a\n>   ```'],
	['spaces that do not break', 'Bonjour\u00a0! 10\u00a0km', 'Bonjour\u00a0! 10\u00a0km'],
	['code in a quote', '> ```\n> a\n>   <b>\n> ```', '> ```\n> a\n>   <b>\n> ```'],
	['code that holds its own fences', '````md\n```js\na\n```\n````', '````md\n```js\na\n```\n````'],
])('keeps a note with %s editable, and as it was after an edit', async (_name, markdown, kept) => {
	await open(markdown);
	expect(editable(markdown)).toBe(true);
	await add('end');
	expect(saved()).toBe(`${kept}\n\nend`);
	const again = saved();
	await open(again);
	expect(editable(again)).toBe(true);
	await add('more');
	expect(saved()).toBe(`${again}\n\nmore`);
});

it('gives code a fence longer than the ones typed in it', async () => {
	await open('Text');
	await act(async () => void editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'codeBlock', content: [{ type: 'text', text: '````\na\n````' }] }));
	expect(saved().trim()).toBe('Text\n\n`````\n````\na\n````\n`````');
});

it('leaves a note to Raw when a row of a table has more cells than its header', async () => {
	await open('| a | b |\n| --- | --- |\n| 1 | 2 | 3 |');
	expect(onLossy).toHaveBeenCalledTimes(1);
	await open('| a | b |\n| --- | --- |\n| 1 | 2 \\| 3 |  |');
	expect(onLossy).not.toHaveBeenCalled();
});

it('leaves a note to Raw when a save would add a blank to its nested list that starts with code', async () => {
	await open('- one\n  - ```\n    a\n    ```');
	expect(onLossy).toHaveBeenCalledTimes(1);
	await open('one\n\n&nbsp;\n\ntwo');
	expect(onLossy).not.toHaveBeenCalled();
});

it.each([
	['https://a.example/x_y_z', 'https://a.example/x_y_z', ''],
	['www.a.example/a*b', 'http://www.a.example/a*b', ''],
	['https://a.example/a_(b)_c).', 'https://a.example/a_(b)_c', ').'],
])('keeps the address %s working after it is saved', async (typed, address, after) => {
	await open('Text');
	await add(`see ${typed}`);
	await open(saved());
	const link = text().querySelector('a');
	expect(link).toHaveAttribute('href', address);
	expect(link?.closest('p')?.textContent).toBe(`see ${typed}`);
	expect(link?.textContent).toBe(typed.slice(0, typed.length - after.length));
});

it('leaves an address in code as it is', async () => {
	await open('`https://a.example/x_y`');
	await add('end');
	expect(saved()).toBe('`https://a.example/x_y`\n\nend');
});

it('leaves a typed file name as text and makes a typed web address a link', async () => {
	await open('Text');
	type(' readme.md and main.py:12 ');
	expect(text().querySelector('a')).toBeNull();
	type('https://a.example ');
	expect(text().querySelector('a')).toHaveAttribute('href', 'https://a.example');
});

it('keeps a pasted picture whose name has square brackets, and one described in several lines', async () => {
	Object.assign(window, { agent: { importWorkspaceAsset: jest.fn().mockResolvedValue('assets/shot.png') } });
	await open('Text');
	const file = Object.assign(new File(['x'], 'shot [draft].png'), { arrayBuffer: async () => new ArrayBuffer(1) });
	fireEvent.paste(text(), { clipboardData: { files: [file], getData: () => '', types: [] } });
	await waitFor(() => expect(onChange).toHaveBeenCalled());
	expect(saved()).toContain('![shot draft](assets/shot.png)');
	await act(async () => void editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'image', attrs: { src: 'b.png', alt: 'two\n  lines\\' } }));
	expect(saved()).toContain('![two lines](b.png)');
	await open(saved());
	expect([...text().querySelectorAll('img')].map((image) => image.getAttribute('alt'))).toEqual(['shot draft', 'two lines']);
});

it('replaces the found text itself after a capital dotted İ', async () => {
	await open('İİ one two');
	act(() => finder?.replace('one', 'three', true));
	expect(saved()).toBe('İİ three two');
	act(() => finder?.replace('İ', 'I', true));
	expect(saved()).toBe('II three two');
});
