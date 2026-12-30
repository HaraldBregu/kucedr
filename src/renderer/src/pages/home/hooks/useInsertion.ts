import { useCallback, useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/react';

const INSERTION_META = 'dictation';

// Where dictated text goes in the prompt. write gives false, and writes nothing, once another chat's prompt is the one shown.
export function useInsertion(editor: Editor | null, chat: string) {
	const rangeRef = useRef<{ editor: Editor; chat: string; from: number; to: number } | null>(null);
	const shownRef = useRef({ editor, chat });
	useEffect(() => {
		shownRef.current = { editor, chat };
		return () => {
			shownRef.current = { editor: null, chat };
		};
	}, [editor, chat]);

	useEffect(() => {
		if (!editor) return;
		const remap = ({ transaction }: { transaction: Editor['state']['tr'] }): void => {
			const range = rangeRef.current;
			if (range?.editor !== editor || transaction.getMeta(INSERTION_META)) return;
			const from = transaction.mapping.map(range.from, 1);
			rangeRef.current = { ...range, from, to: Math.max(from, transaction.mapping.map(range.to, -1)) };
		};
		editor.on('transaction', remap);
		return () => {
			editor.off('transaction', remap);
		};
	}, [editor]);

	const begin = useCallback((): void => {
		if (!editor) return;
		const at = editor.state.selection.to;
		rangeRef.current = { editor, chat, from: at, to: at };
	}, [editor, chat]);

	const write = useCallback(
		(text: string): boolean => {
			const range = rangeRef.current;
			const shown = shownRef.current;
			if (!range || range.editor !== shown.editor || range.chat !== shown.chat || range.editor.isDestroyed) return false;
			const { editor } = range;
			const { doc, tr } = editor.state;
			const before = doc.textBetween(Math.max(0, range.from - 1), range.from);
			const after = doc.textBetween(range.to, Math.min(doc.content.size, range.to + 1));
			const spaced = text
				? `${before && !/\s/.test(before) ? ' ' : ''}${text}${/[\p{L}\p{N}]/u.test(after) ? ' ' : ''}`
				: '';
			if (spaced) tr.insertText(spaced, range.from, range.to);
			else tr.delete(range.from, range.to);
			editor.view.dispatch(tr.setMeta(INSERTION_META, true));
			rangeRef.current = { ...range, to: range.from + spaced.length };
			return true;
		},
		[]
	);

	return { begin, write };
}
