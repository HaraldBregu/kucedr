import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Fragment, Slice, type Node as DocumentNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state';
import type { Step } from '@tiptap/pm/transform';
import { SPEECH_MAX_TEXT_LENGTH } from '@shared/speech_types';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { PromptEditor } from '@/components/prompt-editor';
import { PromptSubmit } from '@/components/prompt-submit';
import { PromptInputActions } from '@/components/ui/prompt-input';
import { Model } from '../home/Model';
import { linkAddresses } from './Addresses';
import { modelChoice } from './Choice';
import { AI_DRAFT } from './Draft';
import { MediaModel } from './MediaModel';
import { Option } from './Option';
import { libraryFileUrl } from '@/pages/library/url';
import { readEffort } from '../home/effort/read';
import { unescapeMarkdown } from '@/lib/unescape';
import { autoUpdate, flip, offset, shift, size, useFloating } from '@floating-ui/react-dom';
import type { ChainedCommands, Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import { useTranslation } from 'react-i18next';
import {
	AudioLines,
	Bold,
	Code,
	Check,
	ChevronDown,
	Columns3,
	Eraser,
	FileBox,
	FileCode,
	Heading1,
	Heading2,
	Heading3,
	HardDrive,
	MoveHorizontal,
	Search,
	Sparkles,
	SpellCheck,
	Shrink,
	Expand,
	Globe,
	Library,
	ImageIcon,
	Italic,
	Link,
	List,
	ListChecks,
	ListOrdered,
	Loader2,
	Minus,
	Quote,
	Redo2,
	Rows3,
	Strikethrough,
	Table,
	Trash2,
	Type,
	Underline,
	Undo2,
} from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usePluginScripts } from '@/hooks/use-plugin-scripts';
import type { PluginScriptInfo } from '../../../../shared/plugin_types';
import { getShortcutLabel, type ShortcutId } from '@shared/app_types';
import { platform } from '@/lib/platform';

const inlineAiKey = new PluginKey('workspaceInlineAi');
const PROMPT_CONTEXT = 10_000;
const promptPosition = (state: EditorState): number => inlineAiKey.getState(state)?.find()[0]?.from ?? state.selection.to;


interface Action {
	readonly label: string;
	readonly icon: typeof Bold;
	readonly shortcutId?: ShortcutId;
	readonly active?: string | [string, Record<string, unknown>];
	readonly run: (chain: ChainedCommands) => ChainedCommands;
}

interface ToolbarItem {
	readonly label: string;
	readonly icon: typeof Bold;
	readonly run: () => void;
	readonly active?: boolean;
}

const GROUPS: Action[][] = [
	[
		{ label: 'settings.shortcuts.keys.editorUndo', icon: Undo2, shortcutId: 'editorUndo', run: (chain) => chain.undo() },
		{ label: 'settings.shortcuts.keys.editorRedo', icon: Redo2, shortcutId: 'editorRedo', run: (chain) => chain.redo() },
	],
	[
		{ label: 'settings.shortcuts.keys.editorHeading1', icon: Heading1, shortcutId: 'editorHeading1', active: ['heading', { level: 1 }], run: (chain) => chain.toggleHeading({ level: 1 }) },
		{ label: 'settings.shortcuts.keys.editorHeading2', icon: Heading2, shortcutId: 'editorHeading2', active: ['heading', { level: 2 }], run: (chain) => chain.toggleHeading({ level: 2 }) },
		{ label: 'settings.shortcuts.keys.editorHeading3', icon: Heading3, shortcutId: 'editorHeading3', active: ['heading', { level: 3 }], run: (chain) => chain.toggleHeading({ level: 3 }) },
	],
	[
		{ label: 'settings.shortcuts.keys.editorBold', icon: Bold, shortcutId: 'editorBold', active: 'bold', run: (chain) => chain.toggleBold() },
		{ label: 'settings.shortcuts.keys.editorItalic', icon: Italic, shortcutId: 'editorItalic', active: 'italic', run: (chain) => chain.toggleItalic() },
		{ label: 'settings.shortcuts.keys.editorUnderline', icon: Underline, shortcutId: 'editorUnderline', active: 'underline', run: (chain) => chain.toggleUnderline() },
		{ label: 'settings.shortcuts.keys.editorStrikethrough', icon: Strikethrough, shortcutId: 'editorStrikethrough', active: 'strike', run: (chain) => chain.toggleStrike() },
		{ label: 'settings.shortcuts.keys.editorInlineCode', icon: Code, shortcutId: 'editorInlineCode', active: 'code', run: (chain) => chain.toggleCode() },
		{ label: 'settings.shortcuts.keys.editorClearFormatting', icon: Eraser, shortcutId: 'editorClearFormatting', run: (chain) => chain.unsetAllMarks().clearNodes() },
	],
	[
		{ label: 'settings.shortcuts.keys.editorBulletedList', icon: List, shortcutId: 'editorBulletedList', active: 'bulletList', run: (chain) => chain.toggleBulletList() },
		{ label: 'settings.shortcuts.keys.editorNumberedList', icon: ListOrdered, shortcutId: 'editorNumberedList', active: 'orderedList', run: (chain) => chain.toggleOrderedList() },
		{ label: 'settings.shortcuts.keys.editorTaskList', icon: ListChecks, shortcutId: 'editorTaskList', active: 'taskList', run: (chain) => chain.toggleTaskList() },
		{ label: 'workspaceEditor.quote', icon: Quote, shortcutId: 'editorQuote', active: 'blockquote', run: (chain) => chain.toggleBlockquote() },
		{ label: 'settings.shortcuts.keys.editorCodeBlock', icon: FileCode, shortcutId: 'editorCodeBlock', active: 'codeBlock', run: (chain) => chain.toggleCodeBlock() },
		{ label: 'workspaceEditor.divider', icon: Minus, run: (chain) => chain.setHorizontalRule() },
		{ label: 'workspaceEditor.table', icon: Table, run: (chain) => chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }) },	],
];

const TABLE_ACTIONS: Action[] = [
	{ label: 'workspaceEditor.addRow', icon: Rows3, run: (chain) => chain.addRowAfter() },
	{ label: 'workspaceEditor.addColumn', icon: Columns3, run: (chain) => chain.addColumnAfter() },
	{ label: 'workspaceEditor.deleteRow', icon: Rows3, run: (chain) => chain.deleteRow() },
	{ label: 'workspaceEditor.deleteColumn', icon: Columns3, run: (chain) => chain.deleteColumn() },
	{ label: 'workspaceEditor.deleteTable', icon: Trash2, run: (chain) => chain.deleteTable() },
];

const AI_ACTIONS = [
	{ label: 'imageNode.aiEditTitle', instruction: '', icon: Sparkles },
	{ label: 'workspaceEditor.improve', instruction: 'Improve writing', icon: Sparkles },
	{ label: 'workspaceEditor.fixSpelling', instruction: 'Fix spelling and grammar', icon: SpellCheck },
	{ label: 'workspaceEditor.shorter', instruction: 'Make shorter', icon: Shrink },
	{ label: 'workspaceEditor.longer', instruction: 'Make longer', icon: Expand },
];

interface WorkspaceToolbarProps {
	readonly toolbarTarget: HTMLElement | null;
	readonly editor: Editor;
	readonly linkOpen: boolean;
	readonly onLinkOpenChange: (open: boolean) => void;
	readonly onInsertFromComputer: () => void;
	readonly onInsertFromLibrary: () => void;
	readonly onInsertFromUrl: () => void;
	readonly onInsertScript: (script: PluginScriptInfo) => void;
	readonly onFind: () => void;
	readonly onSave: () => void;
	readonly wide: boolean;
	readonly onWideChange: (wide: boolean) => void;
}

const RATIO_INPUTS = ['aspect_ratio', 'size'];
const VOICE_INPUTS = ['voice', 'voice_id'];

export function WorkspaceToolbar({ toolbarTarget, editor, linkOpen, onLinkOpenChange, onInsertFromComputer, onInsertFromLibrary, onInsertFromUrl, onInsertScript, wide, onWideChange, onFind, onSave }: WorkspaceToolbarProps): React.JSX.Element {
	const { t } = useTranslation();
	const groups = GROUPS.map((group) => group.map((action) => ({ ...action, label: t(action.label) })));
	const tableActions = TABLE_ACTIONS.map((action) => ({ ...action, label: t(action.label) }));
	const textLabel = t('settings.embedding.input', 'Text');
	const [ai, setAi] = useState<{ from: number; to: number; text: string; doc: DocumentNode; prompt: string; result: string; error: string; loading: boolean; autoApply: boolean } | null>(null);
	const [aiTarget, setAiTarget] = useState<HTMLElement | null>(null);
	const [mode, setMode] = useState<'text' | 'image' | 'voice'>('text');
	const [mediaSelection, setMediaSelection] = useState({ providerId: '', modelId: '' });
	const requestId = useRef(0);
	const streamId = useRef<string | null>(null);
	const restore = useRef<(() => void) | null>(null);
	useEffect(() => () => { requestId.current++; if (streamId.current) void window.models.text.cancelStream(streamId.current); }, []);
	const [href, setHref] = useState('');
	const [selection, setSelection] = useState(false);
	const [stylesOpen, setStylesOpen] = useState(false);
	const [slash, setSlash] = useState<{ from: number; to: number; query: string } | null>(null);
	const [selected, setSelected] = useState(0);
	const [dismissed, setDismissed] = useState<number | null>(null);
	const { byFence } = usePluginScripts();
	const { refs: { setReference, setFloating }, elements: { floating: floatingElement }, floatingStyles, update: updatePosition } = useFloating({ placement: slash ? 'bottom-start' : 'top', middleware: [offset(8), flip(), shift({ padding: 8 }), size({ padding: 8, apply({ availableHeight, elements }) { elements.floating.style.maxHeight = `${Math.max(0, availableHeight)}px`; } })], whileElementsMounted: autoUpdate });
	const { refs: { setReference: setStyleReference, setFloating: setStyleFloating }, floatingStyles: stylePosition } = useFloating({ placement: 'bottom-start', middleware: [offset(8), flip(), shift({ padding: 8 })], whileElementsMounted: autoUpdate });
	const textBeforePrompt = useEditorState({ editor, selector: ({ editor: current }) => mode === 'voice' ? current.state.doc.textBetween(0, promptPosition(current.state), '\n').trim() : '' });
	const speechText = ai?.text.trim() || textBeforePrompt;
	const speechTooLong = speechText.length > SPEECH_MAX_TEXT_LENGTH;
	const state = useEditorState({ editor, selector: ({ editor: current }) => ({
		active: groups.flat().map((action) => action.active ? typeof action.active === 'string' ? current.isActive(action.active) : current.isActive(...action.active) : false),
		table: current.isActive('table'), link: current.isActive('link'), canUndo: current.can().undo(), canRedo: current.can().redo(),
	}) });
	const scriptCommands = [...byFence].map(([, script]) => ({ label: script.title, icon: FileBox, run: () => onInsertScript(script) }));
	const allCommands = [
		...groups.flat().map((action) => ({ label: action.label, icon: action.icon, run: () => action.run(editor.chain().focus()).run() })),
		...(state.table ? tableActions.map((action) => ({ label: action.label, icon: action.icon, run: () => action.run(editor.chain().focus()).run() })) : []),
		{ label: t('imageNode.aiEditTitle', 'Edit with AI'), icon: Sparkles, run: () => openAi() },
		{ label: t('workspaceEditor.link', 'Link'), icon: Link, run: () => onLinkOpenChange(true) },
		{ label: t('workspaceEditor.insertComputer', 'Insert from computer'), icon: HardDrive, run: onInsertFromComputer },
		{ label: t('workspaceEditor.insertLibrary', 'Insert from library'), icon: Library, run: onInsertFromLibrary },
		{ label: t('workspaceEditor.insertUrl', 'Insert from URL'), icon: Globe, run: onInsertFromUrl },
		...scriptCommands,
		{ label: t('workspaceSidebar.findInFile', 'Find in file'), icon: Search, run: onFind },
		{ label: t('workspaceSidebar.fullWidth', 'Full width'), icon: MoveHorizontal, run: () => onWideChange(!wide) },
	];
	const commands = allCommands.filter((command) => !((command.label === groups[0][0].label && !state.canUndo) || (command.label === groups[0][1].label && !state.canRedo)) && command.label.toLowerCase().includes(slash?.query.toLowerCase() ?? ''));

	useEffect(() => {
		let selecting = false;
		let frame = 0;
		const update = (): void => {
			const { from, to, empty, $from } = editor.state.selection;
			const types = new Set<string>();
			editor.state.doc.nodesBetween(from, to, (node) => { types.add(`${node.type.name}${node.attrs.level ?? ''}`); return false; });
			const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
			const match = empty && editor.isFocused && !$from.parent.type.spec.code ? before.match(/(?:^|[\s\ufffc])\/((?:[^/\s][^/]*)?)$/) : null;
			const start = match ? from - match[1].length - 1 : null;
			setSlash(start !== null && start !== dismissed ? { from: start, to: from, query: match![1] } : null);
			setSelection(editor.state.selection instanceof TextSelection && !empty && types.size === 1 && editor.isFocused && !selecting);
			if (start === null || start !== dismissed) setDismissed(null);
		};
		const startPointerSelection = (event: PointerEvent): void => {
			if (!editor.isInitialized || !(event.target instanceof Node) || !editor.view.dom.contains(event.target)) return;
			cancelAnimationFrame(frame);
			selecting = true;
			setSelection(false);
		};
		const finishPointerSelection = (): void => {
			if (!selecting) return;
			selecting = false;
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(update);
		};
		document.addEventListener('pointerdown', startPointerSelection);
		document.addEventListener('pointerup', finishPointerSelection);
		document.addEventListener('pointercancel', finishPointerSelection);
		editor.on('transaction', update);
		editor.on('focus', update);
		editor.on('blur', update);
		update();
		return () => { cancelAnimationFrame(frame); document.removeEventListener('pointerdown', startPointerSelection); document.removeEventListener('pointerup', finishPointerSelection); document.removeEventListener('pointercancel', finishPointerSelection); editor.off('transaction', update); editor.off('focus', update); editor.off('blur', update); };
	}, [editor, dismissed]);

	useEffect(() => {
		const updateSelection = (): void => {
			if (!editor.isFocused) return;
			const { doc, selection: { from, to } } = editor.state;
			setAi((current) => current && !current.loading && !current.autoApply ? { ...current, from, to, text: doc.textBetween(from, to, '\n'), doc, error: '' } : current);
		};
		editor.on('selectionUpdate', updateSelection);
		return () => { editor.off('selectionUpdate', updateSelection); };
	}, [editor]);

	useEffect(() => { if (!selection) setStylesOpen(false); }, [selection]);
	useEffect(() => { setSelected(0); }, [slash?.query]);
	useEffect(() => { floatingElement?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [selected, floatingElement]);
	useEffect(() => {
		if (!slash && !selection && !linkOpen) return;
		setReference({
			contextElement: editor.view.dom,
			getBoundingClientRect: () => {
				if (!slash) {
					const range = editor.view.dom.ownerDocument.getSelection();
					if (range && range.rangeCount && !range.isCollapsed) return range.getRangeAt(0).getBoundingClientRect();
				}
				const pos = editor.view.coordsAtPos(Math.min(slash?.to ?? editor.state.selection.from, editor.state.doc.content.size));
				return new DOMRect(pos.left, pos.top, pos.right - pos.left, pos.bottom - pos.top);
			},
		});
		void updatePosition();
	}, [editor, slash, selection, linkOpen, setReference, updatePosition]);
	useEffect(() => { if (linkOpen) setHref(editor.getAttributes('link').href ?? ''); }, [editor, linkOpen]);
	useEffect(() => {
		if (!linkOpen) return;
		const dismiss = (event: PointerEvent): void => {
			if (event.target instanceof Node && !floatingElement?.contains(event.target) && !editor.view.dom.contains(event.target)) onLinkOpenChange(false);
		};
		document.addEventListener('pointerdown', dismiss);
		return () => document.removeEventListener('pointerdown', dismiss);
	}, [editor, floatingElement, linkOpen, onLinkOpenChange]);

	const openAi = (instruction = ''): void => {
		setMode('text');
		const { from, to } = editor.state.selection;
		const text = editor.state.doc.textBetween(from, to, '\n');
		const value = { from, to, text, doc: editor.state.doc, prompt: instruction, result: '', error: '', loading: false, autoApply: Boolean(instruction) };
		setAi(value);
		if (!instruction) {
			const target = document.createElement('div');
			target.contentEditable = 'false';
			target.className = 'my-4 w-full';
			target.dataset.position = String(editor.state.selection.$to.depth ? editor.state.selection.$to.after(1) : to);
			setAiTarget(target);
		}
		if (instruction) generate(value);
	};
	const generate = (value: NonNullable<typeof ai>): void => {
		const instruction = unescapeMarkdown(value.prompt).trim();
		if (mode === 'voice' && !value.autoApply ? !speechText || speechTooLong : !instruction) return;
		const id = ++requestId.current;
		setAi({ ...value, loading: true, error: '', result: '' });
		if (mode === 'voice' && !value.autoApply) {
			void Promise.all([window.app.getWorkspaceVoiceModel(), window.app.getWorkspaceModelOptions()]).then(async ([{ providerId, modelId }, options]) => {
				if (!providerId || !modelId) throw new Error(t('workspaceEditor.selectVoiceModel', 'Select a workspace voice model first.'));
				if (requestId.current !== id) return;
				const voice = modelChoice('text-to-speech', VOICE_INPUTS, providerId, modelId, options)?.value;
				const result = await window.models.voice.createVoice({ text: speechText, providerId, modelId, voice });
				if (requestId.current !== id) return;
				if (!editor.state.doc.eq(value.doc)) throw new Error(t('workspaceEditor.documentChanged', 'The document changed. Please start again.'));
				editor.chain().focus().insertContentAt(promptPosition(editor.state), { type: 'image', attrs: { src: libraryFileUrl(result.path), alt: t('workspaceEditor.generatedVoice', 'Generated voice') } }).run();
				setAi(null);
			}).catch((error: unknown) => {
				if (requestId.current === id) setAi((current) => current ? { ...current, loading: false, error: error instanceof Error ? error.message : t('workspaceEditor.voiceFailed', 'Unable to generate voice.') } : null);
			});
			return;
		}
		if (mode === 'image' && !value.autoApply) {
			void Promise.all([window.app.getWorkspaceImageModel(), window.app.getWorkspaceModelOptions()]).then(async ([{ providerId, modelId }, options]) => {
				if (!providerId || !modelId) throw new Error(t('workspaceEditor.selectImageModel', 'Select a workspace image model first.'));
				if (requestId.current !== id) return;
				const prompt = value.text ? `${instruction}\n\nSelected text:\n${value.text}` : instruction;
				const ratio = modelChoice('text-to-image', RATIO_INPUTS, providerId, modelId, options);
				const result = await window.models.image.createImage({ prompt, providerId, modelId, options: ratio ? { [ratio.name]: ratio.value } : undefined });
				if (requestId.current !== id) return;
				if (!editor.state.doc.eq(value.doc)) throw new Error(t('workspaceEditor.documentChanged', 'The document changed. Please start again.'));
				if (!result.path) throw new Error(t('bots.imageNotSaved', 'Unable to save the generated image.'));
				editor.chain().focus().insertContentAt(value.to, { type: 'image', attrs: { src: libraryFileUrl(result.path), alt: instruction } }).run();
				setAi(null);
			}).catch((error: unknown) => {
				if (requestId.current === id) setAi((current) => current ? { ...current, loading: false, error: error instanceof Error ? error.message : t('workspaceEditor.imageFailed', 'Unable to generate image.') } : null);
			});
			return;
		}
		const { doc } = editor.state;
		if (!doc.eq(value.doc)) {
			setAi({ ...value, loading: false, error: t('workspaceEditor.documentChanged', 'The document changed. Please start again.') });
			return;
		}
		const $from = doc.resolve(value.from);
		const $to = doc.resolve(value.to);
		let { from, to } = value;
		for (let depth = 1; depth <= $from.depth; depth++) if ($from.node(depth).type.name === 'table' && $from.sharedDepth(value.to) < depth + 2) from = Math.min(from, $from.before(depth));
		for (let depth = 1; depth <= $to.depth; depth++) if ($to.node(depth).type.name === 'table' && $from.sharedDepth(value.to) < depth + 2) to = Math.max(to, $to.after(depth));
		const selected = $from.parent.isTextblock && !$from.parent.type.spec.code && $from.sameParent($to)
			? doc.copy(Fragment.from(editor.schema.nodes.paragraph.create(null, doc.slice(from, to).content)))
			: doc.cut(from, to);
		const source = from < to ? editor.markdown?.serialize(linkAddresses(selected.toJSON())) ?? value.text : '';
		if (source) onSave();
		const prompt = `Return only the resulting text in the original language, preserving relevant Markdown formatting. ${source ? `Edit the following text: ${instruction}\n\nText:\n${source}` : `Complete the document at the cursor following this instruction: ${instruction}\n\nReturn only the new text to insert, without repeating the existing text.\n\nBefore the cursor:\n${doc.textBetween(Math.max(0, value.from - PROMPT_CONTEXT), value.from, '\n')}\n\nAfter the cursor:\n${doc.textBetween(value.to, Math.min(doc.content.size, value.to + PROMPT_CONTEXT), '\n')}`}`;
		const stream = crypto.randomUUID();
		streamId.current = stream;
		let output = '';
		let end = to;
		let expectedDoc = value.doc;
		const inverted: Step[] = [];
		restore.current = () => {
			restore.current = null;
			if (!source || !output || !editor.state.doc.eq(expectedDoc)) return;
			const transaction = editor.state.tr.setMeta(AI_DRAFT, true);
			for (const step of inverted) transaction.step(step);
			editor.view.dispatch(transaction);
		};
		void window.app.getWorkspaceModel().then(({ providerId, modelId }) => {
			if (!providerId || !modelId) throw new Error(t('workspaceEditor.selectModel', 'Select a workspace model first.'));
			if (requestId.current !== id) return;
			return window.models.text.streamText(stream, { prompt, providerId, modelId, effort: readEffort(providerId, modelId) }, (delta) => {
				if (requestId.current !== id) return;
				if (!editor.state.doc.eq(expectedDoc)) {
					restore.current = null;
					requestId.current++;
					void window.models.text.cancelStream(stream);
					setAi((current) => current ? { ...current, loading: false, error: t('workspaceEditor.documentChanged', 'The document changed. Please start again.') } : null);
					return;
				}
				if (!delta) return;
				const start = output ? end : from;
				const transaction = editor.state.tr.insertText(delta, start, end).setMeta(AI_DRAFT, Boolean(source));
				end = transaction.mapping.map(end, 1);
				transaction.steps.forEach((step, index) => inverted.unshift(step.invert(transaction.docs[index])));
				editor.view.dispatch(transaction);
				output += delta;
				expectedDoc = editor.state.doc;
			});
		}).then((result) => {
			if (requestId.current !== id) return;
			if (output.trim()) {
				if (!editor.state.doc.eq(expectedDoc)) {
					restore.current = null;
					setAi((current) => current ? { ...current, loading: false, error: t('workspaceEditor.documentChanged', 'The document changed. Please start again.') } : null);
					return;
				}
				restore.current?.();
				if (source && editor.markdown) editor.view.dispatch(editor.state.tr.replaceRange(from, to, Slice.maxOpen(editor.schema.nodeFromJSON(editor.markdown.parse(output)).content)));
				else editor.commands.insertContentAt({ from: value.from, to: end }, output, { contentType: 'markdown' });
				if (result?.stopReason === 'max_tokens') setAi((current) => current ? { ...current, loading: false, error: t('workspaceEditor.outputLimit', 'The reply reached the model output limit and was cut off.') } : null);
				else setAi(null);
			} else {
				restore.current?.();
				setAi((current) => current ? { ...current, loading: false, error: t('workspaceEditor.noText', 'No text was generated. Please try again.') } : null);
			}
		}).catch((error: unknown) => {
			if (requestId.current !== id) return;
			restore.current?.();
			setAi((current) => current ? { ...current, loading: false, error: error instanceof Error ? error.message : t('workspaceEditor.textFailed', 'Unable to generate text.') } : null);
		}).finally(() => { if (streamId.current === stream) streamId.current = null; });
	};
	const stopAi = (): void => {
		requestId.current++;
		if (streamId.current) void window.models.text.cancelStream(streamId.current);
		restore.current?.();
		setAi(null);
	};
	const submitAi = (): void => {
		if (!ai) return;
		if (ai.loading) stopAi();
		else generate(ai);
	};
	const inlineActive = Boolean(ai && !ai.autoApply);
	useEffect(() => {
		if (!aiTarget || !inlineActive) return;
		const position = Number(aiTarget.dataset.position);
		editor.registerPlugin(new Plugin({ key: inlineAiKey, state: { init: (_, state) => DecorationSet.create(state.doc, [Decoration.widget(Math.min(position, state.doc.content.size), aiTarget, { side: 1, stopEvent: () => true, ignoreSelection: true })]), apply: (transaction, decorations) => decorations.map(transaction.mapping, transaction.doc) }, props: { decorations(state) { return inlineAiKey.getState(state); } } }));
		const timer = setTimeout(() => aiTarget.querySelector<HTMLElement>('[contenteditable="true"]')?.focus(), 0);
		return () => { clearTimeout(timer); editor.unregisterPlugin(inlineAiKey); };
	}, [editor, aiTarget, inlineActive]);

	const execute = (index: number): void => {
		const command = commands[index];
		if (!command || !slash) return;
		editor.chain().focus().deleteRange({ from: slash.from, to: slash.to }).run();
		setSlash(null);
		command.run();
	};
	useEffect(() => {
		if (!slash || !commands.length) return;
		const keydown = (event: KeyboardEvent): void => {
			if (!slash) return;
			if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDismissed(slash.from); setSlash(null); }
			else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); setSelected((index) => commands.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length : 0); }
			else if (event.key === 'Enter' && commands[selected]) { event.preventDefault(); event.stopPropagation(); execute(selected); }
		};
		const dom = editor.view.dom;
		dom.addEventListener('keydown', keydown, true);
		return () => dom.removeEventListener('keydown', keydown, true);
	});

	const isActive = (action: Action): boolean => action.active ? typeof action.active === 'string' ? editor.isActive(action.active) : editor.isActive(...action.active) : false;
	const item = (action: Action): ToolbarItem => ({ label: action.label, icon: action.icon, run: () => action.run(editor.chain().focus()).run(), active: action.active ? isActive(action) : undefined });
	const button = ({ label, icon: Icon, run, active }: ToolbarItem, disabled?: boolean): React.JSX.Element => <Tooltip key={label}><TooltipTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={label} disabled={disabled} aria-pressed={active} className={active ? 'bg-(--note-selected) text-foreground hover:bg-(--note-selected)' : 'text-muted-foreground hover:text-foreground'} onMouseDown={(event) => event.preventDefault()} onClick={run}><Icon /></Button>} /><TooltipContent>{label}</TooltipContent></Tooltip>;
	const menu = (label: string, items: ToolbarItem[], Icon?: typeof Bold): React.JSX.Element => <DropdownMenu key={label}>
		<DropdownMenuTrigger asChild><Button type="button" variant="ghost" size={Icon ? 'sm' : 'icon-sm'} aria-label={label} className={`${Icon ? 'gap-0.5 px-1.5' : ''} ${items.some((entry) => entry.active) ? 'bg-(--note-selected) text-foreground hover:bg-(--note-selected)' : 'text-muted-foreground hover:text-foreground'}`} onMouseDown={(event) => event.preventDefault()}>{Icon ? <Icon className="size-4" /> : null}<ChevronDown /></Button></DropdownMenuTrigger>
		<DropdownMenuContent align="start" onCloseAutoFocus={(event) => { event.preventDefault(); if (document.activeElement === document.body) editor.commands.focus(); }}>{items.map((entry) => <DropdownMenuItem key={entry.label} onSelect={entry.run}><entry.icon />{entry.label}{entry.active ? <Check className="ml-auto" /> : null}</DropdownMenuItem>)}</DropdownMenuContent>
	</DropdownMenu>;
	const section = (label: string, children: React.ReactNode): React.JSX.Element => <section className="max-w-full shrink-0"><div role="toolbar" aria-label={label} className="flex flex-wrap items-center justify-start gap-0.5">{children}</div></section>;
	const toolbar = toolbarTarget ? createPortal(
		<div className="flex w-full flex-wrap items-center justify-start gap-2">
		{section(t('editorSidebar.history', 'History'), <>{button(item(groups[0][0]), !state.canUndo)}{button(item(groups[0][1]), !state.canRedo)}</>)}
		{section(t('workspaceEditor.editorActions', 'Editor actions'), <><Select value={groups[1].find(isActive)?.label ?? textLabel} onValueChange={(value) => {
			if (value === textLabel) editor.chain().focus().setParagraph().run();
			else groups[1].find((action) => action.label === value)?.run(editor.chain().focus()).run();
		}}><SelectTrigger size="sm" aria-label={t('workspaceEditor.heading', 'Heading')} className="w-28"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={textLabel}>{textLabel}</SelectItem>{groups[1].map((action) => <SelectItem key={action.label} value={action.label}>{action.label}</SelectItem>)}</SelectContent></Select>{groups[2].map((action) => button(item(action)))}</>)}
		{section(t('workspaceEditor.blocks', 'Blocks'), <>{groups[3].slice(0, 5).map((action) => button(item(action)))}</>)}
		{section(t('workspaceEditor.insertTools', 'Insert & tools'), <>{button({ label: t('workspaceEditor.link', 'Link'), icon: Link, run: () => onLinkOpenChange(true), active: state.link })}{groups[3].slice(5).map((action) => button(item(action)))}{button({ label: t('workspaceEditor.insertComputer', 'Insert from computer'), icon: HardDrive, run: onInsertFromComputer })}{button({ label: t('workspaceEditor.insertLibrary', 'Insert from library'), icon: Library, run: onInsertFromLibrary })}{button({ label: t('workspaceEditor.insertUrl', 'Insert from URL'), icon: Globe, run: onInsertFromUrl })}{scriptCommands.length > 0 ? menu(t('workspaceEditor.insertScript', 'Insert script'), scriptCommands, FileBox) : null}{state.table ? menu(t('workspaceEditor.tableActions', 'Table actions'), tableActions.map(item), Table) : null}</>)}
		<section className="shrink-0"><div role="toolbar" aria-label={t('workspaceEditor.aiWriting', 'AI writing')} className="flex items-center">
			<DropdownMenu>
				<DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceEditor.aiWriting', 'AI writing')} disabled={ai?.loading} onMouseDown={(event) => event.preventDefault()}><Sparkles /></Button></DropdownMenuTrigger>
				<DropdownMenuContent align="start">{AI_ACTIONS.map(({ label, instruction, icon: Icon }) => <DropdownMenuItem key={label} disabled={instruction !== '' && editor.state.selection.empty} onSelect={() => openAi(instruction)}><Icon />{t(label)}</DropdownMenuItem>)}</DropdownMenuContent>
			</DropdownMenu>
		</div></section>
		</div>, toolbarTarget) : null;
	const inlineAi = ai && !ai.autoApply && aiTarget ? createPortal(<div className="space-y-2" data-slot="inline-ai-composer">
				{mode === 'voice' && speechText ? <span role="status" className="inline-flex rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{ai.text.trim() ? t('workspaceEditor.selectedText', 'Selected text') : t('workspaceEditor.textBefore', 'Text before the prompt')} · {t('workspaceEditor.characters', { number: speechText.length.toLocaleString(), defaultValue: '{{number}} characters' })}</span> : mode !== 'voice' && ai.text ? <span role="status" className="inline-flex rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{t('workspaceEditor.selectedRange', { from: ai.from, to: ai.to, defaultValue: 'Selected {{from}}–{{to}}' })}</span> : null}
				<PromptEditor detachedControls expanded={false} hideEditor={mode === 'voice'} inputClassName={mode === 'voice' ? 'min-h-0 pt-2' : undefined} ariaLabel={t('workspaceEditor.aiInstruction', 'AI instruction')} placeholder={mode === 'image' ? t('workspaceEditor.describeImage', 'Describe an image') : t('composer.askAnything', 'Ask anything')} value={ai.prompt} onValueChange={(prompt) => setAi({ ...ai, prompt })} onSubmit={submitAi} isLoading={ai.loading} maxHeight={360} wrapperClassName="max-w-none" className="w-full" leadingAction={<div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}><DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm" className="h-9 rounded-full px-2 text-sm text-foreground shadow-none hover:text-foreground" aria-label={t('workspaceEditor.generationType', 'Generation type')} disabled={ai.loading}>{mode === 'image' ? <ImageIcon /> : mode === 'voice' ? <AudioLines /> : <Type />}{mode === 'image' ? t('imageViewer.title', 'Image') : mode === 'voice' ? t('settings.tabs.voice', 'Voice') : t('settings.embedding.input', 'Text')}<ChevronDown /></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => setMode('text')}><Type />{t('settings.embedding.input', 'Text')}</DropdownMenuItem><DropdownMenuItem onSelect={() => setMode('image')}><ImageIcon />{t('imageViewer.title', 'Image')}</DropdownMenuItem><DropdownMenuItem onSelect={() => setMode('voice')}><AudioLines />{t('settings.tabs.voice', 'Voice')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>{mode === 'image' ? <Option capability="text-to-image" names={RATIO_INPUTS} label={t('workspaceEditor.aspectRatio', 'Aspect ratio')} {...mediaSelection} disabled={ai.loading} /> : mode === 'voice' ? <Option capability="text-to-speech" names={VOICE_INPUTS} label={t('settings.tabs.voice', 'Voice')} {...mediaSelection} disabled={ai.loading} /> : null}</div>} footerContent={<div className="flex min-w-0 items-center text-xs text-muted-foreground">{mode === 'image' ? <MediaModel key="image" kind="image" onSelectionChange={setMediaSelection} /> : mode === 'voice' ? <MediaModel key="voice" kind="voice" onSelectionChange={setMediaSelection} /> : <Model workspace />}</div>} trailingAction={<PromptInputActions className="justify-end gap-1.5"><PromptSubmit isLoading={ai.loading} disabled={mode === 'voice' && !ai.loading && (!speechText || speechTooLong)} onAction={submitAi} /></PromptInputActions>} />
				{ai.loading ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" />{mode === 'image' ? t('workspaceEditor.generatingImage', 'Generating image…') : mode === 'voice' ? t('workspaceEditor.generatingVoice', 'Generating voice…') : t('workspaceEditor.improvingText', 'Improving text…')}</p> : null}
				{mode === 'voice' && !ai.loading && speechTooLong ? <p role="alert" className="text-sm text-destructive">{t('workspaceEditor.speechTooLong', { length: speechText.length.toLocaleString(), max: SPEECH_MAX_TEXT_LENGTH.toLocaleString(), defaultValue: 'This text is too long to convert to voice ({{length}} of {{max}} characters). Select a shorter part of the document.' })}</p> : null}
				{mode === 'voice' && !speechText ? <p role="status" className="text-sm text-muted-foreground">{t('workspaceEditor.noTextBefore', 'There is no text before the prompt. Select the text to convert to voice.')}</p> : null}
				{ai.error ? <p role="alert" className="text-sm text-destructive">{ai.error}</p> : null}
				<div className="flex justify-end gap-1"><Button type="button" variant="ghost" size="sm" onClick={() => { stopAi(); editor.commands.focus(); }}>{t('common.close', 'Close')}</Button></div>
			</div>, aiTarget) : null;
	if (inlineActive) return <>{toolbar}{inlineAi}</>;
	if ((!slash || !commands.length) && !selection && !linkOpen && (!ai || !ai.autoApply)) return <>{toolbar}{inlineAi}</>;
	return (<>{toolbar}{inlineAi}{createPortal(
		<div ref={setFloating} style={floatingStyles} className={`z-50 overflow-y-auto border bg-popover p-1 text-popover-foreground shadow-lg ${!slash && !linkOpen ? 'rounded-xl py-2' : 'rounded-md'}`}>
			{linkOpen ? <form className="flex w-80 items-center gap-1" onSubmit={(event) => {
				event.preventDefault();
				const chain = editor.chain().focus().extendMarkRange('link');
				if (href.trim()) chain.setLink({ href: href.trim() }).run(); else chain.unsetLink().run();
				onLinkOpenChange(false);
			}} onKeyDown={(event) => { if (event.key === 'Escape') { onLinkOpenChange(false); editor.commands.focus(); } }}>
				<Input autoFocus aria-label={t('workspaceEditor.linkUrl', 'Link URL')} placeholder="https://" value={href} className="h-8 text-sm" onChange={(event) => setHref(event.target.value)} />
				<Button type="submit" size="sm">{t('imageNode.aiApply', 'Apply')}</Button>
				{state.link ? <Button type="button" variant="ghost" size="sm" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onLinkOpenChange(false); }}>{t('common.remove', 'Remove')}</Button> : null}
			</form> : slash ? <div className="flex w-64 flex-col">
				<div role="listbox" aria-label={t('workspaceEditor.commands', 'Editor commands')} className="max-h-72 min-h-0 overflow-auto">
				{commands.map((command, index) => <button key={command.label} type="button" role="option" aria-selected={index === selected} className={`flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm ${index === selected ? 'bg-accent text-accent-foreground' : ''}`} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setSelected(index)} onClick={() => execute(index)}><command.icon className="size-4" />{command.label}</button>)}
				</div>
				<div className="mt-1 flex shrink-0 items-center justify-between gap-2 border-t px-2 pb-1 pt-2 text-xs text-muted-foreground"><span>↑↓ {t('workspaceEditor.navigate', 'Navigate')}</span><span>↵ {t('workspaceEditor.select', 'Select')}</span><span>Esc {t('common.close', 'Close')}</span></div>
			</div> : <div role="toolbar" aria-label={t('workspaceEditor.selectionFormatting', 'Selection formatting')} className="flex flex-col gap-1">
				<Button ref={setStyleReference} type="button" variant="ghost" size="sm" className="h-8 w-full justify-start gap-1.5 rounded-lg px-2 text-xs font-medium" aria-label={t('workspaceEditor.textStyle', 'Text style')} aria-expanded={stylesOpen} aria-haspopup="menu" onMouseDown={(event) => event.preventDefault()} onClick={() => setStylesOpen(!stylesOpen)}>
					<Type className="size-4 text-muted-foreground" />
					<span className="flex-1 truncate text-left">{[...groups[1], ...groups[3].slice(0, 3)].find((action) => action.active && (typeof action.active === 'string' ? editor.isActive(action.active) : editor.isActive(...action.active)))?.label ?? t('workspaceEditor.defaultText', 'Default text')}</span>
					<ChevronDown className="size-3.5 text-muted-foreground" />
				</Button>
				{stylesOpen ? createPortal(<div ref={setStyleFloating} style={stylePosition} role="menu" aria-label={t('workspaceEditor.textStyles', 'Text styles')} className="z-50 w-52 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg">
					<div className="px-2 pb-1 pt-1 text-xs font-medium text-muted-foreground">{t('workspaceEditor.turnInto', 'Turn into')}</div>
					<button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent" onMouseDown={(event) => event.preventDefault()} onClick={() => { editor.chain().focus().clearNodes().setParagraph().run(); setStylesOpen(false); }}><span className="flex size-7 items-center justify-center rounded-md border bg-muted/40"><Type className="size-4" /></span><span className="flex-1">{t('workspaceEditor.defaultText', 'Default text')}</span>{editor.isActive('paragraph') && !editor.isActive('bulletList') && !editor.isActive('orderedList') && !editor.isActive('taskList') && !editor.isActive('blockquote') ? <Check className="size-4 text-muted-foreground" /> : null}</button>
					{[...groups[1], ...groups[3].slice(0, 3)].map((action) => <button key={action.label} type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent" onMouseDown={(event) => event.preventDefault()} onClick={() => { action.run(editor.chain().focus()).run(); setStylesOpen(false); }}><span className="flex size-7 items-center justify-center rounded-md border bg-muted/40"><action.icon className="size-4" /></span><span className="flex-1">{action.label}</span>{action.active && (typeof action.active === 'string' ? editor.isActive(action.active) : editor.isActive(...action.active)) ? <Check className="size-4 text-muted-foreground" /> : null}</button>)}
				</div>, document.body) : null}
				<div className="mx-1 h-px bg-border" />
				<div className="flex flex-wrap items-center justify-center gap-0.5">
					{groups[2].map((action, index) => <Tooltip key={action.label}><TooltipTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={action.label} aria-pressed={action.active ? state.active[5 + index] : undefined} className={`rounded-lg ${state.active[5 + index] ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'}`} onMouseDown={(event) => event.preventDefault()} onClick={() => action.run(editor.chain().focus()).run()}><action.icon /></Button>} /><TooltipContent>{action.label}{action.shortcutId ? <span className="opacity-60">{getShortcutLabel(action.shortcutId, platform)}</span> : null}</TooltipContent></Tooltip>)}
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceEditor.link', 'Link')} aria-pressed={state.link} className={`rounded-lg ${state.link ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'}`} onMouseDown={(event) => event.preventDefault()} onClick={() => onLinkOpenChange(true)}><Link /></Button>
				</div>
				<div className="mx-1 h-px bg-border" />
				<div className="flex flex-col">
					{groups[3].slice(0, 3).map((action, index) => <Button key={action.label} type="button" variant="ghost" size="sm" aria-pressed={state.active[11 + index]} className={`h-8 justify-start gap-2 rounded-lg px-2 ${state.active[11 + index] ? 'bg-accent text-accent-foreground' : ''}`} onMouseDown={(event) => event.preventDefault()} onClick={() => action.run(editor.chain().focus()).run()}><action.icon className="text-muted-foreground" />{action.label}</Button>)}
				</div>
				{ai?.autoApply && ai.error ? <p role="alert" className="max-w-64 px-2 text-sm text-destructive">{ai.error}</p> : null}
				<div className="mx-1 h-px bg-border" />
				<div className="flex flex-col">
					{[...AI_ACTIONS.slice(1), AI_ACTIONS[0]].map(({ label, instruction }) => <Button key={label} type="button" variant="ghost" size="sm" className="h-8 justify-start gap-2 px-2" onMouseDown={(event) => event.preventDefault()} disabled={ai?.loading} onClick={() => openAi(instruction)}>{ai?.loading && ai.prompt === instruction ? <Loader2 className="animate-spin text-muted-foreground" /> : <Sparkles className="text-muted-foreground" />}{t(label)}</Button>)}
				</div>
			</div>}
		</div>, document.body)}</>
	);
}
