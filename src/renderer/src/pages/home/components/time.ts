export function messageTime(ms: number): string {
	const date = new Date(ms);
	const now = new Date();
	const time = { hour: '2-digit', minute: '2-digit' } as const;
	if (date.toDateString() === now.toDateString()) {
		const today = new Intl.RelativeTimeFormat([], { numeric: 'auto' }).format(0, 'day');
		return `${today.charAt(0).toLocaleUpperCase()}${today.slice(1)}, ${date.toLocaleTimeString([], time)}`;
	}
	const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';
	return date.toLocaleString([], { day: 'numeric', month: 'short', year, ...time });
}
