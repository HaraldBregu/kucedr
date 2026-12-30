import type { Mark, Node, Schema } from '@tiptap/pm/model';

export function lines(schema: Schema, text: string, marks?: readonly Mark[]): Node {
	return schema.nodes.paragraph.create(
		null,
		text.split(/\r\n?|\n/).flatMap((line, index) => [
			...(index > 0 ? [schema.nodes.hardBreak.create()] : []),
			...(line ? [schema.text(line, marks)] : []),
		])
	);
}
