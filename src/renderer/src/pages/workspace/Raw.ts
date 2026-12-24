import { IMAGE_LINE } from './Images';

export function rawOnly(markdown: string): boolean {
	if (/^(---|\+\+\+)[ \t]*\r?\n(?=\S)[\s\S]*?\n(\1|\.\.\.)[ \t]*(\r?\n|$)/.test(markdown)) return true;
	if (/^(?:[ \t>*+\d.)-]+(?:`{3,}|~{3,})|`{4,}|~{3,})/m.test(markdown)) return true;
	const text = markdown.replace(/^```[\s\S]*?(?:^```|(?![\s\S]))|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\r?\n)[\s\S])*?(?<!`)\1(?!`)/gm, '`');
	if (/<[!?]|<\/?[a-z][a-z\d-]*(?:\s[^<>]*)?\/?>/i.test(text)) return true;
	if (/(?<!\\)(?:\[\^|\[\[|\[!\[|\]\(\s*<)|^[ \t]*>[ \t]*\[!|^[ \t]*\[[^\]\n]+\]:[ \t]*<?#/m.test(text)) return true;
	for (const [, label] of text.matchAll(/^ {0,3}\[([^\]\n]+)\]:[ \t]*\S/gm)) if (text.toLowerCase().split(`[${label.toLowerCase()}]`).length < 3) return true;
	for (const [math] of text.matchAll(/\$\$[^$]+\$\$|\$(?=\S)[^$\n]+(?<=\S)\$(?!\d)/g)) if (/[\\_*]/.test(math)) return true;
	return text.split(/\r?\n/).some((line) => line.includes('![') && !IMAGE_LINE.test(line));
}
