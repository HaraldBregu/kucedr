export function ago(ms: number, locale: string): string {
	const minutes = Math.round((ms - Date.now()) / 60000);
	const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
	if (minutes > -1) return format.format(0, 'second');
	if (minutes > -60) return format.format(minutes, 'minute');
	if (minutes > -1440) return format.format(Math.round(minutes / 60), 'hour');
	return format.format(Math.round(minutes / 1440), 'day');
}
