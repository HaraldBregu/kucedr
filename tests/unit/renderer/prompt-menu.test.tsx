import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Editor } from '@tiptap/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import { PromptEditor } from '../../../src/renderer/src/components/prompt-editor';
import { openMention } from '../../../src/renderer/src/lib/mention';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';

jest.mock('../../../node_modules/@tiptap/markdown/node_modules/marked', () =>
	jest.requireActual('../../../node_modules/@tiptap/markdown/node_modules/marked/lib/marked.umd.js')
);

const skill = (name: string, more: Record<string, unknown> = {}): Record<string, unknown> => ({
	id: `skill/${name}`,
	name,
	description: `Does ${name}`,
	manifest: {},
	...more,
});
const theme = { id: 'night', title: 'Night', enabled: true, plugin: { id: 'themes', name: 'Themes' } };
const listCommands = jest.fn();
const setSelectedTheme = jest.fn();
const openApp = jest.fn();
const submit = jest.fn();
let editor: Editor;
let text: string;

function Place(): React.JSX.Element {
	return <p data-testid="place">{useLocation().pathname}</p>;
}

function Prompt({ initial = '', ...props }: { readonly initial?: string } & Partial<React.ComponentProps<typeof PromptEditor>>): React.JSX.Element {
	const [value, setValue] = useState(initial);
	return (
		<PromptEditor
			value={value}
			onValueChange={(next) => {
				text = next;
				setValue(next);
			}}
			onSubmit={submit}
			ariaLabel="Message"
			skillIds={[]}
			onEditorReady={(ready) => {
				editor = ready;
			}}
			{...props}
		/>
	);
}

const open = async (props: React.ComponentProps<typeof Prompt> = {}, route = '/home'): Promise<void> => {
	text = props.initial ?? '';
	render(
		<MemoryRouter initialEntries={[route]}>
			<Prompt {...props} />
			<Place />
		</MemoryRouter>
	);
	await act(() => new Promise((resolve) => setTimeout(resolve)));
};
const type = (value: string): void => act(() => void editor.commands.insertContent(value));
const key = (name: string): void => void fireEvent.keyDown(screen.getByRole('textbox', { name: 'Message' }), { key: name });
const option = (name: RegExp): Promise<HTMLElement> => screen.findByRole('option', { name });
const labels = (): string[] => screen.queryAllByRole('option').map((item) => item.querySelector('.truncate:not(.text-xs)')?.textContent ?? '');

beforeAll(async () => {
	Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
	Range.prototype.getBoundingClientRect = () => new DOMRect();
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	submit.mockReset();
	openApp.mockReset().mockResolvedValue(undefined);
	setSelectedTheme.mockReset().mockResolvedValue(undefined);
	listCommands.mockReset().mockResolvedValue([{ name: 'review', description: 'Reviews the change' }, { name: 'clear', description: 'Its own clear' }]);
	Object.assign(window, {
		apps: { list: jest.fn().mockResolvedValue([{ id: 'chart', title: 'Chart', mode: 'window', metadata: { entry: 'index.html' } }, { id: 'notes', title: 'Notes', mode: 'extension', metadata: { entry: 'index.html' } }]), open: openApp },
		skills: { list: jest.fn().mockResolvedValue([skill('writer'), skill('broken', { diagnostics: [{ level: 'error' }] }), skill('codex-only', { manifest: { harnesses: ['codex'] } })]) },
		bots: { list: jest.fn().mockResolvedValue([{ id: 'b1', name: 'Ada [QA]', detail: 'Tests' }]) },
		coding: { listCommands },
		agent: {
			listWorkspaceFiles: jest.fn().mockResolvedValue([
				{ type: 'directory', path: 'notes', children: [{ type: 'directory', path: 'notes\\2026', children: [] }, { type: 'file', path: 'notes/todo.md' }] },
				{ type: 'file', path: 'notes.txt' },
			]),
		},
		app: {
			themes: jest.fn().mockResolvedValue([theme]),
			getSelectedTheme: jest.fn().mockResolvedValue(null),
			setSelectedTheme,
			onThemesChanged: () => () => undefined,
			onThemeModeChanged: () => () => undefined,
			getSidebarTranslucency: jest.fn().mockResolvedValue(true),
			setSidebarTranslucency: jest.fn().mockResolvedValue(undefined),
		},
	});
});

describe('slash menu', () => {
	it('offers only the skills that load here, and writes the command of the picked one', async () => {
		await open({ initial: '/' });
		await option(/writer/);
		expect(labels()).toContain('writer');
		expect(labels()).not.toContain('broken');
		expect(labels()).not.toContain('codex-only');
		await userEvent.click(await option(/writer/));
		expect(text).toBe('/skill skill/writer ');
		expect(submit).not.toHaveBeenCalled();
	});

	it('offers to put away a skill the chat already has', async () => {
		await open({ initial: '/writer', skillIds: ['SKILL/writer'] });
		await userEvent.click(await option(/writer/));
		expect(text).toBe('/skill off skill/writer ');
	});

	it('leaves out the skills a bot may not use', async () => {
		await open({ initial: '/', skills: [] });
		await option(/Ada/);
		expect(labels()).not.toContain('writer');
	});

	it('takes the keys while it is open, so Enter picks and does not send', async () => {
		await open({ initial: '/task' });
		await option(/task_list/);
		const first = labels()[0];
		key('ArrowDown');
		expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
		key('ArrowUp');
		key('Enter');
		expect(text).toBe(`${first} `);
		expect(submit).not.toHaveBeenCalled();
	});

	it('sends with Enter once Escape closed it', async () => {
		await open({ initial: '/task' });
		await option(/task_list/);
		key('Escape');
		expect(screen.queryAllByRole('option')).toEqual([]);
		key('Enter');
		expect(submit).toHaveBeenCalledTimes(1);
		expect(text).toBe('/task');
	});

	it('stays closed for a path or a slash later in the message', async () => {
		await open({ initial: 'look at /tmp' });
		await screen.findByRole('textbox', { name: 'Message' });
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(window.skills.list).not.toHaveBeenCalled();
	});

	it("lists a coding agent's own commands in place of the skills and task commands", async () => {
		await open({ initial: '/', harness: { id: 'codex', name: 'Codex' } });
		await option(/review/);
		expect(listCommands).toHaveBeenCalledWith('codex');
		expect(labels().filter((label) => label === '/clear')).toHaveLength(1);
		expect(screen.queryByText('Its own clear')).not.toBeInTheDocument();
		expect(labels()).not.toContain('writer');
		expect(labels()).not.toContain('/task_list');
		await userEvent.click(await option(/review/));
		expect(text).toBe('/review ');
	});

	it('names a bot whose name has brackets as one link', async () => {
		await open({ initial: '/ada' });
		await userEvent.click(await option(/Ada/));
		await waitFor(() => expect(editor.getText()).toContain('@Ada [QA]'));
		expect(editor.getHTML()).toContain('href="#bot-b1"');
		expect(editor.getHTML().match(/<a /g)).toHaveLength(1);
	});

	it('leaves out what the bots window cannot show', async () => {
		await open({ initial: '/' }, '/');
		await option(/Chart/);
		expect(labels()).not.toContain('Notes');
		expect(labels()).not.toContain('Terminal');
	});

	it('cannot upload files to a model that takes none', async () => {
		await open({ initial: '/upload', filesAccept: '' });
		const upload = await option(/Upload files/);
		expect(upload).toHaveAttribute('aria-disabled', 'true');
		await userEvent.click(upload);
		expect(text).toBe('/upload');
	});

	it('opens an app or a settings page and empties the message', async () => {
		await open({ initial: '/chart' });
		await userEvent.click(await option(/Chart/));
		expect(openApp).toHaveBeenCalledWith('chart');
		expect(text).toBe('');
		act(() => void editor.commands.setContent('/plugins', { contentType: 'markdown' }));
		await userEvent.click(await option(/Plugins/));
		expect(screen.getByTestId('place')).toHaveTextContent('/settings/plugins');
		expect(text).toBe('');
	});

	it('shows a theme while it is passed over and puts the old one back when it is not picked', async () => {
		await open({ initial: '/theme' });
		await option(/Night/);
		const at = labels().findIndex((label) => label.startsWith('Night'));
		for (let step = 0; step < at; step += 1) key('ArrowDown');
		expect(setSelectedTheme).toHaveBeenLastCalledWith({ pluginId: 'themes', themeId: 'night' });
		key('Escape');
		await waitFor(() => expect(setSelectedTheme).toHaveBeenLastCalledWith(null));
	});
});

describe('mentions', () => {
	it('lists the bots and folders that match, never files', async () => {
		await open();
		type('put it in @no');
		await option(/^notes$/);
		expect(labels()).toEqual(['notes', 'notes/2026']);
		key('ArrowDown');
		key('Tab');
		expect(editor.getText()).toBe('put it in @notes/2026/ ');
	});

	it('links a picked bot in the middle of a message and keeps the rest', async () => {
		await open();
		type('ask  about it');
		act(() => void editor.commands.setTextSelection(5));
		type('@ad');
		await option(/Ada/);
		key('Enter');
		expect(submit).not.toHaveBeenCalled();
		expect(editor.getText()).toBe('ask @Ada [QA]  about it');
		expect(editor.getHTML()).toContain('href="#bot-b1"');
	});

	it('does not take an e-mail address for a mention', async () => {
		await open();
		type('write to me@notes');
		expect(window.agent.listWorkspaceFiles).not.toHaveBeenCalled();
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
	});

	it('tells the app which bot a clicked mention names', () => {
		const opened = jest.fn();
		window.addEventListener(APP_EVENTS.openBot, opened);
		expect(openMention('#bot-b1')).toBe(true);
		expect((opened.mock.calls[0][0] as CustomEvent).detail).toBe('b1');
		expect(openMention('#other')).toBe(false);
		expect(openMention(null)).toBe(false);
		expect(opened).toHaveBeenCalledTimes(1);
		window.removeEventListener(APP_EVENTS.openBot, opened);
	});
});

describe('earlier messages', () => {
	it('come back with the arrow keys, in an empty message only', async () => {
		await open({ history: ['first <b>', 'second'] });
		key('ArrowUp');
		expect(editor.getText()).toBe('second');
		key('ArrowUp');
		expect(editor.getText()).toBe('first <b>');
		key('ArrowUp');
		expect(editor.getText()).toBe('first <b>');
		key('ArrowDown');
		expect(editor.getText()).toBe('second');
		key('ArrowDown');
		expect(text).toBe('');
	});

	it('leave what is being written alone', async () => {
		await open({ history: ['first'], initial: 'a new one' });
		key('ArrowUp');
		expect(text).toBe('a new one');
	});
});
