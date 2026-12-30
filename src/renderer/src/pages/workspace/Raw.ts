import { codeLines } from './Fences';
import { IMAGE_LINE } from './Images';

export function rawOnly(markdown: string): boolean {
	if (/^(---|\+\+\+)[ \t]*\r?\n(?=\S)[\s\S]*?\n(\1|\.\.\.)[ \t]*(\r?\n|$)/.test(markdown)) return true;
	const lines = markdown.split(/\r?\n/);
	const code = codeLines(lines);
	const prose = lines.map((line, index) => (code[index] ? '' : line)).join('\n');
	if (/^[ \t>*+\d.)-]*(?:`{3,}[^`\n]*$|~{3,})/m.test(prose)) return true;
	const text = prose.replace(/(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\1(?!`)/g, '`');
	const own = /<(u|em)>([\s\S]+?)<\/\1>/g;
	const foreign = text.replace(/^[ \t>]*\|.*$/gm, (row) => row.replaceAll('<br>', '')).replace(own, '$2').replace(own, '$2');
	if (/<[!?]|<\/?[a-z][a-z\d-]*(?:\s[^<>]*)?\/?>/i.test(foreign)) return true;
	if (/(?<!\\)(?:\[\^|\[\[|\[!\[|\]\(\s*<)|^[ \t]*>[ \t]*\[!|^[ \t]*\[[^\]\n]+\]:[ \t]*<?#/m.test(text)) return true;
	for (const [, label] of text.matchAll(/^ {0,3}\[([^\]\n]+)\]:[ \t]*\S/gm)) if (text.toLowerCase().split(`[${label.toLowerCase()}]`).length < 3) return true;
	for (const [math] of text.matchAll(/\$\$[^$]+\$\$|\$(?=\S)[^$\n]+(?<=\S)\$(?!\d)/g)) if (/[\\_*]/.test(math)) return true;
	return text.split('\n').some((line) => line.includes('![') && !IMAGE_LINE.test(line));
}
