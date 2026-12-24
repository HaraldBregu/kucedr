// Claude Code's own rules for folders it must stay out of: its file tools refuse them and its searches leave them out.
// A path from the root starts with two slashes there, and a Windows drive is written as its letter.
export function claudeDenies(folders: readonly string[]): string[] {
	return folders.flatMap((folder) => {
		const root = folder.replace(/^([a-z]):/i, (_drive, letter: string) => `/${letter.toLowerCase()}`).replaceAll('\\', '/');
		return [`Read(/${root}/**)`, `Edit(/${root}/**)`];
	});
}
