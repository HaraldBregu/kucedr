const CHARACTERS: Record<string, string> = { lt: '<', gt: '>', amp: '&', nbsp: '', '#32': ' ', '#9': '\t' };

export function unescapeMarkdown(markdown: string): string {
	return markdown.replace(
		/(`+)(?!`)[\s\S]*?[^`]\1(?!`)|`+|\\([\\`*_[\]~!])|&(lt|gt|amp|nbsp|#32|#9);/g,
		(match: string, _fence?: string, character?: string, entity?: string) =>
			character ?? (entity ? CHARACTERS[entity] : match)
	);
}
