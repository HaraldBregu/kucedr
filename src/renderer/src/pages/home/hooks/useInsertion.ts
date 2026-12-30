import { useCallback, useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import { active } from '@/spaces/active';
import { draftMoves } from '../attachments/move';
import { movedDraft } from '../attachments/moved';
import { giveDraft } from '../draft/give';

const INSERTION_META = 'dictation';

// Where dictated text goes in the prompt. Once another prompt is shown, write gives it to the chat it was spoken in.
export function useInsertion(editor: Editor | null, chat: string) {
	const rangeRef = useRef<{
		editor: Editor | null;
		chat: string;
		workspace: string;
		moves: number;
		text: string;
		from: number;
		to: number;
	} | null>(null);
	const shownRef = useRef({ editor, chat });
	useEffect(() => {
		shownRef.current = { editor, chat };
		return () => {
			if (rangeRef.current) rangeRef.current = { ...rangeRef.current, editor: null };
		};
	}, [editor, chat]);

	useEffect(() => {
		if (!editor) return;
		const remap = ({ transaction }: { transaction: Editor['state']['tr'] }): void => {
			const range = rangeRef.current;
			if (range?.editor !== editor || transaction.getMeta(INSERTION_META)) return;
			// The prompt was filled anew, so its places are gone.
			if (transaction.getMeta('preventUpdate')) {
				rangeRef.current = { ...range, editor: null };
				return;
			}
			const from = transaction.mapping.map(range.from, 1);
			rangeRef.current = { ...range, from, to: Math.max(from, transaction.mapping.map(range.to, -1)) };
		};
		editor.on('transaction', remap);
		return () => {
			editor.off('transaction', remap);
		};
	}, [editor]);

	const begin = useCallback((): void => {
		const { editor, chat } = shownRef.current;
		const at = editor?.state.selection.to ?? 0;
		rangeRef.current = { editor, chat, workspace: active.id, moves: draftMoves.length, text: '', from: at, to: at };
	}, []);

	const write = useCallback(
		(text: string): void => {
			const range = rangeRef.current;
			if (!range) return;
			const { editor } = range;
			if (!editor || editor.isDestroyed) {
				if (text !== range.text) giveDraft(movedDraft(range.chat, range.moves), text, range.workspace, range.text);
				rangeRef.current = { ...range, editor: null, text };
				return;
			}
			const { doc, tr } = editor.state;
			const before = doc.textBetween(Math.max(0, range.from - 1), range.from);
			const after = doc.textBetween(range.to, Math.min(doc.content.size, range.to + 1));
			const spaced = text
				? `${before && !/\s/.test(before) ? ' ' : ''}${text}${/[\p{L}\p{N}]/u.test(after) ? ' ' : ''}`
				: '';
			if (spaced) tr.insertText(spaced, range.from, range.to);
			else tr.delete(range.from, range.to);
			editor.view.dispatch(tr.setMeta(INSERTION_META, true));
			rangeRef.current = { ...range, text, to: range.from + spaced.length };
		},
		[]
	);

	return { begin, write };
}
