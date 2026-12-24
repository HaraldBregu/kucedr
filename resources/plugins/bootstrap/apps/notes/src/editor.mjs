import { Editor } from '@tiptap/core';
import { BubbleMenu } from '@tiptap/extension-bubble-menu';
import { Image } from '@tiptap/extension-image';
import { renderTableToMarkdown, Table, TableKit } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';

window.createNoteEditor = (element, menu, onChange) =>
	new Editor({
		element,
		extensions: [
			StarterKit.configure({ link: { openOnClick: false } }),
			TaskList,
			TaskItem.configure({ nested: true }),
			TableKit.configure({ table: false }),
			Table.extend({ renderMarkdown: (node, helpers) => renderTableToMarkdown(node, helpers).trim() }),
			Image.configure({ inline: true }),
			Placeholder.configure({ placeholder: 'Start writing…' }),
			Markdown.configure({ markedOptions: { gfm: true } }),
			BubbleMenu.configure({ element: menu, options: { placement: 'top', offset: 8 } }),
		],
		contentType: 'markdown',
		onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
	});
