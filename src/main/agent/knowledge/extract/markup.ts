import { decodeEntities } from './entities';

export function markupText(markup: string, lines: RegExp, cells?: RegExp): string {
	const broken = markup.replace(lines, '\n');
	const marked = cells ? broken.replace(cells, '\t') : broken;
	const end = marked.lastIndexOf('>') + 1;
	return decodeEntities(marked.slice(0, end).replace(/<[a-z!/?][^>]*>/gi, '') + marked.slice(end))
		.replace(/(?<![ \t])[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}
