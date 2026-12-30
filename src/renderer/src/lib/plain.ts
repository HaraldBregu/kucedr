// What the prompt takes over as the plain text it is: a copied table too, as the prompt has none of its own to put it in.
export function plainText(data: DataTransfer | null): string {
	if (!data || data.getData('vscode-editor-data')) return '';
	const html = data.getData('text/html').trim();
	return html && !/<table[\s>]/i.test(html) ? '' : data.getData('text/plain');
}
