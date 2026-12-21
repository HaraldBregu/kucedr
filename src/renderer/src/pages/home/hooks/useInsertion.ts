import { useCallback, useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/react';

const INSERTION_META = 'dictation';

export function useInsertion(editor: Editor | null) {
	const rangeRef = useRef<{ from: number; to: number } | null>(null);

	useEffect(() => {
		if (!editor) return;
		const remap = ({ transaction }: { transaction: Editor['state']['tr'] }): void => {
			const range = rangeRef.current;
			if (!range || transaction.getMeta(INSERTION_META)) return;
			const from = transaction.mapping.map(range.from, 1);
			rangeRef.current = { from, to: Math.max(from, transaction.mapping.map(range.to, -1)) };
		};
		editor.on('transaction', remap);
		return () => {
			editor.off('transaction', remap);
		};
	}, [editor]);

	const begin = useCallback((): void => {
		if (!editor) return;
		const at = editor.state.selection.to;
		rangeRef.current = { from: at, to: at };
	}, [editor]);

	const write = useCallback(
		(text: string): void => {
			const range = rangeRef.current;
			if (!editor || !range) return;
			const { doc, tr } = editor.state;
			const before = doc.textBetween(Math.max(0, range.from - 1), range.from);
			const after = doc.textBetween(range.to, Math.min(doc.content.size, range.to + 1));
			const spaced = text
				? `${before && !/\s/.test(before) ? ' ' : ''}${text}${/[\p{L}\p{N}]/u.test(after) ? ' ' : ''}`
				: '';
			if (spaced) tr.insertText(spaced, range.from, range.to);
			else tr.delete(range.from, range.to);
			editor.view.dispatch(tr.setMeta(INSERTION_META, true));
			rangeRef.current = { from: range.from, to: range.from + spaced.length };
		},
		[editor]
	);

	return { begin, write };
}
