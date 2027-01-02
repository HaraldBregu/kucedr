import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Extension, mergeAttributes, type JSONContent } from '@tiptap/core';
import { CodeBlock } from '@tiptap/extension-code-block';
import { Image } from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { Placeholder, Selection as SelectionHighlight } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state';
import { EditorContent, ReactNodeViewRenderer, useEditor, type NodeViewProps } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { workspaceFileType } from '@shared/workspace';
import { editorMarked } from '@/lib/marked';
import { isRemoteUrl } from '@/lib/remote';
import { libraryFileUrl } from '@/pages/library/url';
import { linkAddresses } from './Addresses';
import { importWorkspaceAssets } from './Assets';
import { WorkspaceAudio } from './Audio';
import { WorkspaceCodeBlock } from './CodeBlock';
import { AI_DRAFT } from './Draft';
import type { CodeMirrorEditorHandle } from './Editor';
import { separateImages } from './Images';
import { label } from './Label';
import { searchKey, WorkspaceSearch } from './Search';
import { markdownShape } from './Shape';
import { workspaceResourceUrl } from './Resource';
import { WorkspaceLibraryPicker } from './LibraryPicker';
import { WorkspaceImagePreview } from './Preview';
import { WorkspaceOutline } from './Outline';
import { WorkspaceRemoteImage } from './Remote';
import { WorkspaceToolbar } from './Toolbar';
import { WorkspaceTableWidths } from './Widths';
import { scoped } from '@/spaces/scoped';
import { WorkspaceUrlDialog } from './UrlDialog';
import { pluginScriptRef } from '../../../../shared/plugin_script_ref';
import { SHORTCUTS, type ShortcutId } from '@shared/app_types';

interface WorkspaceMarkdownEditorProps {
	readonly toolbarTarget: HTMLElement | null;
	readonly path: string;
	readonly value: string;
	readonly onChange: (read: () => string) => void;
	readonly onSave: () => void;
	readonly onLossy: () => void;
	readonly onError: (message: string) => void;
	readonly onOpenLink: (href: string) => void;
	readonly onFind: () => void;
	readonly onMatchCount: (count: number) => void;
	readonly wide: boolean;
	readonly onWideChange: (wide: boolean) => void;
	readonly ref?: React.Ref<Pick<CodeMirrorEditorHandle, 'find' | 'replace' | 'clearSearch'>>;
}

const blanks = (markdown: string): number => markdown.split('&nbsp;').length;

export function WorkspaceMarkdownEditor({
	toolbarTarget,
	path,
	value,
	onChange,
	onSave,
	onLossy,
	onError,
	onOpenLink,
	wide,
	onWideChange,
	onFind,
	onMatchCount,
	ref,
}: WorkspaceMarkdownEditorProps): React.JSX.Element {
	const { t } = useTranslation();
	const [toolbarBottom, setToolbarBottom] = useState(0);
	const [linkOpen, setLinkOpen] = useState(false);
	const [libraryOpen, setLibraryOpen] = useState(false);
	const [urlOpen, setUrlOpen] = useState(false);
	const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const onChangeRef = useRef(onChange);
	useEffect(() => {
		onChangeRef.current = onChange;
	}, [onChange]);
	const editor = useEditor({
		extensions: [
			StarterKit.configure({
				codeBlock: false,
				// A name such as readme.md or main.py:12 is a file, not an address.
				link: { openOnClick: false, shouldAutoLink: (url) => /^(?:[a-z][a-z\d+.-]*:\/\/|mailto:|www\.)|@/i.test(url) },
			}),
			CodeBlock.extend({
				addNodeView: () => ReactNodeViewRenderer(WorkspaceCodeBlock),
				renderMarkdown: ({ attrs, content = [] }) => {
					const code = content.map(({ text }) => text).join('');
					const fence = '`'.repeat(Math.max(3, ...Array.from(code.matchAll(/^ {0,3}(`{3,})[ \t]*$/gm), ([, run]) => run.length + 1)));
					return `${fence}${attrs?.language ?? ''}\n${code}\n${fence}`;
				},
			}),
			TableKit.configure({ table: { resizable: true } }),
			WorkspaceTableWidths.configure({ key: scoped(`workspace-table-widths:${path}`) }),
			TaskList,
			TaskItem.configure({ nested: true }),
			Image.extend({
				// ponytail: audio lives in the image node so `![alt](file.mp3)` round-trips through markdown; give it its own node if it needs more than playback
				addNodeView() {
					const audio = ReactNodeViewRenderer((props: NodeViewProps) => <WorkspaceAudio {...props} path={path} />, { stopEvent: () => true });
					const remote = ReactNodeViewRenderer((props: NodeViewProps) => <WorkspaceRemoteImage {...props} path={path} />, { stopEvent: () => true });
					return (props) => {
						if (workspaceFileType(String(props.node.attrs.src ?? '')).kind === 'audio') return audio(props);
						if (isRemoteUrl(workspaceResourceUrl(path, String(props.node.attrs.src ?? '')))) return remote(props);
						const dom = document.createElement('img');
						const attributes = mergeAttributes(this.options.HTMLAttributes, props.HTMLAttributes);
						for (const [name, value] of Object.entries(attributes)) if (value != null) dom.setAttribute(name, String(value));
						if (typeof attributes.src === 'string') dom.src = workspaceResourceUrl(path, attributes.src);
						return { dom };
					};
				},
				renderMarkdown(node, helpers, context) {
					return this.parent?.({ ...node, attrs: { ...node.attrs, alt: label(String(node.attrs?.alt ?? '')) } }, helpers, context) ?? '';
				},
			}),
			Placeholder.configure({ placeholder: ({ node, pos, hasAnchor }) => node.type.name !== 'paragraph' ? '' : pos === 0 ? t('workspaceEditor.startWritingSlash', 'Start writing, or type / for options…') : hasAnchor ? t('workspaceEditor.slashHint', 'Type / for options…') : '', showOnlyCurrent: false }),
			SelectionHighlight.configure({ className: 'workspace-selection' }),
			Markdown.configure({ marked: editorMarked, markedOptions: { gfm: true } }),
			WorkspaceSearch.configure({ onMatchCount }),
			Extension.create({
				name: 'workspaceShortcuts',
				addKeyboardShortcuts() {
					const bindings: readonly [ShortcutId, () => boolean][] = [
						['editorUndo', () => this.editor.chain().focus().undo().run()],
						['editorRedo', () => this.editor.chain().focus().redo().run()],
						['editorHeading1', () => this.editor.chain().focus().toggleHeading({ level: 1 }).run()],
						['editorHeading2', () => this.editor.chain().focus().toggleHeading({ level: 2 }).run()],
						['editorHeading3', () => this.editor.chain().focus().toggleHeading({ level: 3 }).run()],
						['editorBold', () => this.editor.chain().focus().toggleBold().run()],
						['editorItalic', () => this.editor.chain().focus().toggleItalic().run()],
						['editorUnderline', () => this.editor.chain().focus().toggleUnderline().run()],
						['editorStrikethrough', () => this.editor.chain().focus().toggleStrike().run()],
						['editorInlineCode', () => this.editor.chain().focus().toggleCode().run()],
						['editorClearFormatting', () => this.editor.chain().focus().unsetAllMarks().clearNodes().run()],
						['editorBulletedList', () => this.editor.chain().focus().toggleBulletList().run()],
						['editorNumberedList', () => this.editor.chain().focus().toggleOrderedList().run()],
						['editorTaskList', () => this.editor.chain().focus().toggleTaskList().run()],
						['editorQuote', () => this.editor.chain().focus().toggleBlockquote().run()],
						['editorCodeBlock', () => this.editor.chain().focus().toggleCodeBlock().run()],
					];
					return bindings.reduce<Record<string, () => boolean>>((shortcuts, [id, run]) => {
						const shortcut = SHORTCUTS.find((item) => item.id === id);
						if (shortcut && 'tiptapKey' in shortcut) shortcuts[shortcut.tiptapKey] = run;
						return shortcuts;
					}, {});
				},
			}),
		],
		content: separateImages(value),
		contentType: 'markdown',
		onCreate: ({ editor: created }) => {
			const written = created.markdown!.serialize(linkAddresses(created.getJSON()));
			if (blanks(written) > blanks(value) || markdownShape(separateImages(value)) !== markdownShape(separateImages(written))) onLossy();
		},
		onUpdate: ({ editor: updatedEditor, transaction }) => {
			if (transaction.docChanged && !transaction.getMeta(AI_DRAFT)) onChangeRef.current(() => updatedEditor.markdown!.serialize(linkAddresses(updatedEditor.getJSON())) + (value.endsWith('\n') ? '\n' : ''));
		},
		editorProps: {
			attributes: {
				role: 'textbox',
				'aria-label': t('workspaceEditor.markdownEditor', 'Markdown preview editor'),
				'aria-multiline': 'true',
				class: 'workspace-markdown-preview min-h-[50vh] outline-none',
			},
		},
	});

	useEffect(() => {
		if (!toolbarTarget) {
			setToolbarBottom(0);
			return;
		}
		const observer = new ResizeObserver(() => setToolbarBottom(toolbarTarget.getBoundingClientRect().bottom - (scrollRef.current?.getBoundingClientRect().top ?? 0)));
		observer.observe(toolbarTarget);
		return () => observer.disconnect();
	}, [toolbarTarget]);

	useImperativeHandle(ref, () => {
		const select = (query: string, direction: 'next' | 'previous'): { from: number; to: number } | undefined => {
			const { view } = editor;
			view.dispatch(view.state.tr.setMeta(searchKey, query));
			const matches = searchKey.getState(view.state)?.matches ?? [];
			const { from, to } = view.state.selection;
			const match = direction === 'next'
				? matches.find((item) => item.from > from || (item.from === from && item.to !== to)) ?? matches[0]
				: matches.findLast((item) => item.from < from) ?? matches.at(-1);
			if (!match) return undefined;
			view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, match.from, match.to)));
			const { node } = view.domAtPos(match.from);
			(node instanceof Element ? node : node.parentElement)?.scrollIntoView({ block: 'center' });
			return match;
		};
		return {
			find(query, direction) {
				if (query) select(query, direction);
			},
			replace(query, replacement, all) {
				if (!query) return;
				const { view } = editor;
				view.dispatch(view.state.tr.setMeta(searchKey, query));
				const matches = searchKey.getState(view.state)?.matches ?? [];
				const { from, to } = view.state.selection;
				const targets = all ? matches : matches.filter((item) => item.from === from && item.to === to);
				if (!all && !targets.length) {
					select(query, 'next');
					return;
				}
				const tr = view.state.tr;
				for (const target of [...targets].reverse()) tr.insertText(replacement, target.from, target.to);
				view.dispatch(tr);
				if (!all) select(query, 'next');
			},
			clearSearch() {
				editor.view.dispatch(editor.state.tr.setMeta(searchKey, ''));
			},
		};
	}, [editor]);

	const insertFiles = (files: File[], position?: number): boolean => {
		const imported = importWorkspaceAssets(path, files);
		if (!imported) return false;
		void imported.then((items) => {
			editor.chain().focus().insertContentAt(position ?? editor.state.selection, items.flatMap<JSONContent>(({ file, src, image }) => image
				? [{ type: 'image', attrs: { src, alt: file.name.replace(/\.[^.]+$/, '') } }]
				: [{ type: 'paragraph', content: [{ type: 'text', text: file.name, marks: [{ type: 'link', attrs: { href: src } }] }] }])).command(({ tr }) => {
				if (!(tr.selection instanceof NodeSelection)) return true;
				const after = tr.selection.to;
				if (!tr.doc.resolve(after).nodeAfter) tr.insert(after, tr.doc.type.schema.nodes.paragraph.create());
				tr.setSelection(Selection.near(tr.doc.resolve(after + 1)));
				return true;
			}).run();
		}).catch((cause: unknown) => onError(cause instanceof Error ? cause.message : t('workspaceEditor.addFileFailed', 'Unable to add file.')));
		return true;
	};

	return (
		<div
			className="flex min-h-0 flex-1 flex-col"
			onBlur={onSave}
			onKeyDown={(event) => {
				if (!event.metaKey && !event.ctrlKey) return;
				const key = event.key.toLowerCase();
				const shortcut = SHORTCUTS.find((item) => {
					if (!('tiptapKey' in item) || !item.tiptapKey.startsWith('Mod-')) return false;
					const parts = item.tiptapKey.slice(4).toLowerCase().split('-');
					return parts.at(-1) === key && parts.includes('shift') === event.shiftKey && !event.altKey;
				});
				if (shortcut?.id === 'editorSave') onSave();
				else if (shortcut?.id === 'editorLink') setLinkOpen(true);
				else if (shortcut?.id === 'editorInsertFile') fileInputRef.current?.click();
				else return;
				event.preventDefault();
			}}
			onPasteCapture={(event) => {
				if (!insertFiles(Array.from(event.clipboardData.files))) return;
				event.preventDefault();
				event.stopPropagation();
			}}
			onDropCapture={(event) => {
				if (!insertFiles(Array.from(event.dataTransfer.files), editor.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)) return;
				event.preventDefault();
				event.stopPropagation();
			}}
		>
			{urlOpen ? <WorkspaceUrlDialog onClose={() => setUrlOpen(false)} onInsert={(src, alt) => {
				setUrlOpen(false);
				editor.chain().focus().setImage({ src, alt }).run();
			}} /> : null}
			{libraryOpen ? <WorkspaceLibraryPicker onClose={() => setLibraryOpen(false)} onPick={(file) => {
				setLibraryOpen(false);
				if (workspaceFileType(file.name).kind === 'image') {
					editor.chain().focus().setImage({ src: libraryFileUrl(file.path), alt: file.name.replace(/\.[^.]+$/, '') }).run();
					return;
				}
				void window.agent.readPromptFile(file.path)
					.then((data) => insertFiles([new File([new Uint8Array(data)], file.name)]))
					.catch((cause: unknown) => onError(cause instanceof Error ? cause.message : t('workspaceEditor.addFileFailed', 'Unable to add file.')));
			}} /> : null}
			{previewImage ? <WorkspaceImagePreview {...previewImage} onClose={() => setPreviewImage(null)} /> : null}
			<input ref={fileInputRef} type="file" multiple hidden accept="image/*,audio/*,video/*,application/pdf" onChange={(event) => {
				insertFiles(Array.from(event.target.files ?? []));
				event.target.value = '';
			}} />
			<div className="relative flex min-h-0 flex-1 flex-col">
			<div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
			<EditorContent
				editor={editor}
				className={`workspace-markdown-content mx-auto min-h-full w-full ${wide ? '' : 'max-w-[calc(80ch+4rem)]'} break-words px-5 pb-16 pt-24 sm:px-8`}
				style={toolbarBottom ? { paddingTop: `calc(1rem + ${toolbarBottom}px)` } : undefined}
				onClick={(event) => {
					const href = (event.target as HTMLElement).closest('a')?.getAttribute('href');
					if (href) {
						event.preventDefault();
						onOpenLink(href);
					} else if (event.target instanceof HTMLImageElement) {
						setPreviewImage({ src: event.target.src, alt: event.target.alt });
					} else if (event.target === event.currentTarget && document.getSelection()?.isCollapsed) editor.commands.focus(event.clientY < editor.view.dom.getBoundingClientRect().top ? 'start' : 'end');
				}}
			/>
			</div>
			<WorkspaceToolbar toolbarTarget={toolbarTarget} editor={editor} linkOpen={linkOpen} onLinkOpenChange={setLinkOpen} onInsertFromComputer={() => fileInputRef.current?.click()} onInsertFromLibrary={() => setLibraryOpen(true)} onInsertFromUrl={() => setUrlOpen(true)} onInsertScript={(script) => {
				editor.chain().focus().insertContent({
					type: 'codeBlock',
					attrs: { language: script.fence },
					content: [{ type: 'text', text: JSON.stringify({ script: pluginScriptRef(script.name, script.version, script.plugin), input: script.inputSchema?.examples?.[0] ?? {} }, null, 2) }],
				}).run();
			}}wide={wide} onWideChange={onWideChange} onFind={onFind} onSave={onSave} />
			<WorkspaceOutline editor={editor} container={scrollRef} />
			</div>
		</div>
	);
}
