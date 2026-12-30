import { Marked } from 'marked';

const parser = new Marked({
	gfm: true,
	walkTokens(token) {
		if (token.type !== 'table') return;
		// The parser drops the cells a row has beyond its header, so their text is put back here.
		token.raw.split('\n').slice(2).forEach((line: string, index: number) => {
			const cells = line.replace(/\\./g, 'x').trim().replace(/^\|/, '').split('|').slice(token.header.length);
			for (const text of cells) if (text.trim()) token.rows[index].push({ text, tokens: [{ type: 'text', raw: text, text }], header: false, align: null });
		});
	},
});
const MARKS = new Set(['A', 'CODE', 'DEL', 'EM', 'STRONG', 'U']);

export function markdownShape(markdown: string): string {
	const { body } = new DOMParser().parseFromString(parser.parse(markdown, { async: false }), 'text/html');
	const parts: string[] = [];
	let line: { marks: string[]; text: string }[] = [];
	const close = (tag?: string): void => {
		line.forEach(({ marks, text }, index) => {
			let shown = text;
			if (!marks.includes('CODE')) {
				shown = text.replace(/\s+/g, ' ');
				if (index === 0) shown = shown.trimStart();
				if (index === line.length - 1) shown = shown.trimEnd();
			}
			if (shown) parts.push(`"${marks.join(' ')} ${shown}`);
		});
		line = [];
		if (tag) {
			if (parts.at(-1) === '') parts.pop();
			parts.push(tag);
		} else if (parts.at(-1)?.startsWith('"')) parts.push('');
	};
	const walk = (parent: Node, marks: string[]): void => {
		for (const node of parent.childNodes) {
			if (!(node instanceof Element)) {
				const last = line.at(-1);
				if (last && last.marks.join() === marks.join()) last.text += node.textContent;
				else line.push({ marks, text: node.textContent ?? '' });
				continue;
			}
			const name = [node.tagName, ...Array.from(node.attributes, (attribute) => `${attribute.name}=${attribute.value}`).sort()].join(' ');
			if (MARKS.has(node.tagName)) walk(node, [...new Set([...marks, name])].sort());
			else if (node.tagName === 'PRE') close(`<${name}>${node.innerHTML}`);
			else {
				close(node.tagName === 'P' ? undefined : `<${name}>`);
				walk(node, marks);
				close(node.tagName === 'P' ? undefined : `</${node.tagName}>`);
			}
		}
	};
	walk(body, []);
	close('</BODY>');
	return parts.join('\n');
}
