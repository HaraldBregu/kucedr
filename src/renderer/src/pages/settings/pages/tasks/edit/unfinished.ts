export function unfinished(text: string, loaded: string, stored: string): string[] {
	const left = stored.split('\n');
	const finished = loaded.split('\n').filter((line) => {
		const index = left.indexOf(line);
		if (index === -1) return true;
		left.splice(index, 1);
		return false;
	});
	return text.split('\n').filter((line) => {
		const index = finished.indexOf(line.trim());
		if (index === -1) return true;
		finished.splice(index, 1);
		return false;
	});
}
