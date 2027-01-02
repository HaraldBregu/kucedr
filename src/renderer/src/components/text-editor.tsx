import { useEffect, useRef, type ReactElement } from 'react';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { Fragment, Slice } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { composerKit } from '@/lib/composer';
import { lines } from '@/lib/lines';
import { editorMarked } from '@/lib/marked';
import { openMention } from '@/lib/mention';
import { plainText } from '@/lib/plain';
import { restoreText } from '@/lib/restore';
import { cn } from '@/lib/utils';

export type TextEditorProps = {
	readonly value?: string;
	readonly onValueChange?: (value: string) => void;
	readonly onSubmit?: () => void;
	readonly placeholder?: string;
	readonly disabled?: boolean;
	readonly className?: string;
	readonly ariaLabel?: string;
	readonly onEditorReady?: (editor: Editor) => void;
	readonly onVisualLineChange?: (hasMultipleLines: boolean) => void;
};

function TextEditor({
	value,
	onValueChange,
	onSubmit,
	placeholder,
	disabled = false,
	className,
	ariaLabel,
	onEditorReady,
	onVisualLineChange,
}: TextEditorProps): ReactElement {
	const onValueChangeRef = useRef(onValueChange);
	const onSubmitRef = useRef(onSubmit);
	const onVisualLineChangeRef = useRef(onVisualLineChange);
	const onEditorReadyRef = useRef(onEditorReady);
	const lastEditorValueRef = useRef<string | undefined>(undefined);

	useEffect(() => {
		onValueChangeRef.current = onValueChange;
		onSubmitRef.current = onSubmit;
		onVisualLineChangeRef.current = onVisualLineChange;
		onEditorReadyRef.current = onEditorReady;
	}, [onSubmit, onValueChange, onVisualLineChange, onEditorReady]);

	const reportVisualLineChange = (updatedEditor: Editor): void => {
		if (!onVisualLineChangeRef.current) return;
		const range = updatedEditor.view.dom.ownerDocument.createRange();
		range.selectNodeContents(updatedEditor.view.dom);
		const lineTops = new Set(
			Array.from(range.getClientRects())
				.filter((rect) => rect.width > 0 && rect.height > 0)
				.map((rect) => Math.round(rect.top))
		);
		onVisualLineChangeRef.current?.(lineTops.size > 1);
	};

	const editor = useEditor({
		extensions: [
			composerKit,
			Placeholder.configure({
				placeholder: ({ editor: current }) =>
					(current.options.editorProps.attributes as Record<string, string>)['aria-placeholder'] ?? '',
			}),
			Markdown.configure({ marked: editorMarked }),
		],
		content: value ?? '',
		contentType: 'markdown',
		enablePasteRules: false,
		editable: !disabled,
		onCreate: ({ editor: createdEditor }) => {
			createdEditor.commands.setTextSelection(createdEditor.state.doc.content.size);
			reportVisualLineChange(createdEditor);
		},
		onUpdate: ({ editor: updatedEditor }) => {
			const markdown = updatedEditor.getMarkdown();
			lastEditorValueRef.current = markdown;
			onValueChangeRef.current?.(markdown);
			reportVisualLineChange(updatedEditor);
		},
		editorProps: {
			attributes: {
				role: 'textbox',
				'aria-multiline': 'true',
				...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
				...(placeholder ? { 'aria-placeholder': placeholder } : {}),
				class: 'outline-none [&>p+p]:mt-[1lh]',
			},
			handleClick: (_view, _pos, event) => openMention((event.target as HTMLElement).closest('a')?.getAttribute('href')),
			clipboardTextParser: (text, $context, _plain, view) =>
				Slice.maxOpen(Fragment.from(lines(view.state.schema, text, $context.marks()))),
			handlePaste: (view, event) => {
				const text = plainText(event.clipboardData);
				return text !== '' && view.pasteText(text);
			},
			handleDrop: (view, event) => {
				const files = Array.from(event.dataTransfer?.files ?? []);
				if (files.length === 0) {
					const text = plainText(event.dataTransfer);
					const target = text ? view.posAtCoords({ left: event.clientX, top: event.clientY }) : null;
					if (!target) return false;
					view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(target.pos))));
					view.focus();
					return view.pasteText(text);
				}
				const paths = files
					.map((file) => window.app.getPathForFile(file))
					.filter((path) => path.length > 0);
				if (paths.length > 0) {
					const pos =
						view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ??
						view.state.selection.to;
					view.dispatch(view.state.tr.insertText(paths.join(' '), pos));
				}
				return true;
			},
			handleKeyDown: (view, event) => {
				if (
					event.key !== 'Enter' ||
					event.shiftKey ||
					event.altKey ||
					event.metaKey ||
					event.ctrlKey
				)
					return false;
				// Inside lists and code blocks Enter keeps its editing role
				// (next item / newline); an empty trailing item exits the block first.
				const { $from } = view.state.selection;
				for (let depth = $from.depth; depth > 0; depth--) {
					const nodeName = $from.node(depth).type.name;
					if (nodeName === 'listItem' || nodeName === 'codeBlock') return false;
				}
				// A key held down sends once: the prompt is empty by the next repeat, which would stop the reply.
				if (!event.repeat) onSubmitRef.current?.();
				return true;
			},
		},
	});

	useEffect(() => {
		if (
			!editor ||
			(value ?? '') === lastEditorValueRef.current ||
			editor.getMarkdown() === (value ?? '')
		)
			return;
		const chain = editor.chain().setContent(restoreText(editor, value ?? ''), { emitUpdate: false });
		if (editor.isFocused) chain.focus('end');
		chain.run();
		lastEditorValueRef.current = value ?? '';
		reportVisualLineChange(editor);
	}, [editor, value]);

	useEffect(() => {
		editor?.setEditable(!disabled);
	}, [editor, disabled]);

	useEffect(() => {
		if (editor) onEditorReadyRef.current?.(editor);
	}, [editor]);

	return <EditorContent editor={editor} className={cn('w-full', className)} />;
}

export { TextEditor };
