import { createNodeFromContent, type Editor } from '@tiptap/core';
import type { Fragment, Node } from '@tiptap/pm/model';
import { trimMessage } from '@shared/trim';
import { lines } from './lines';
import { unescapeMarkdown } from './unescape';

// A text put back in the prompt is read as Markdown only where that sends the same text again; else its lines are shown as they are.
export function restoreText(editor: Editor, markdown: string): Node | Fragment {
	const text = unescapeMarkdown(markdown);
	const content = createNodeFromContent(editor.markdown?.parse(markdown) ?? '', editor.schema);
	const sent = editor.markdown?.serialize(content.toJSON()) ?? '';
	return trimMessage(unescapeMarkdown(sent)) === trimMessage(text) ? content : lines(editor.schema, text);
}
