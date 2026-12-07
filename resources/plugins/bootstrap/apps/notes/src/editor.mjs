import { Editor } from '@tiptap/core';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';

window.createNoteEditor = (element, onChange) =>
	new Editor({
		element,
		extensions: [
			StarterKit.configure({ link: { openOnClick: false } }),
			TaskList,
			TaskItem.configure({ nested: true }),
			Placeholder.configure({ placeholder: 'Start writing…' }),
			Markdown.configure({ markedOptions: { gfm: true } }),
		],
		contentType: 'markdown',
		onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
	});
