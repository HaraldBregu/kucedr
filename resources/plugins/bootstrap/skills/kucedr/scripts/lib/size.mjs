const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export function size(bytes) {
	const unit = Math.min(UNITS.length - 1, Math.floor(Math.log10(Math.max(bytes, 1)) / 3));
	return `${(bytes / 1000 ** unit).toFixed(unit ? 1 : 0)} ${UNITS[unit]}`;
}
