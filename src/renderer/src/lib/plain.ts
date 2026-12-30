// What the prompt takes over as the plain text it is: a copied table too, as the prompt has none of its own to put it in, and a
// word or part of a line from VS Code, whose lines become a code block.
export function plainText(data: DataTransfer | null): string {
	if (!data) return '';
	if (data.getData('vscode-editor-data')) return /[\r\n]/.test(data.getData('text/plain')) ? '' : data.getData('text/plain');
	const html = data.getData('text/html').trim();
	return html && !/<table[\s>]/i.test(html) ? '' : data.getData('text/plain');
}
