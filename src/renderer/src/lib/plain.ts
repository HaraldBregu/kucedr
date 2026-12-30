// What the prompt takes over as the plain text it is, line by line.
export function plainText(data: DataTransfer | null): string {
	if (!data || data.getData('vscode-editor-data') || data.getData('text/html').trim()) return '';
	return data.getData('text/plain');
}
