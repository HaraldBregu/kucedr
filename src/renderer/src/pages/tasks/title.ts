export function taskTitle(text: string): string {
	return text.trim().split('\n')[0].slice(0, 60);
}
