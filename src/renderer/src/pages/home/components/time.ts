export function messageTime(ms: number, language: string): string {
	const date = new Date(ms);
	const now = new Date();
	const time = { hour: '2-digit', minute: '2-digit' } as const;
	if (date.toDateString() === now.toDateString()) {
		const today = new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(0, 'day');
		return `${today.charAt(0).toLocaleUpperCase(language)}${today.slice(1)}, ${date.toLocaleTimeString(language, time)}`;
	}
	const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';
	return date.toLocaleString(language, { day: 'numeric', month: 'short', year, ...time });
}
