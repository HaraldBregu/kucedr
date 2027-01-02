export function envHeaders(variable: string): Record<string, null> {
	const names = (process.env[variable] ?? '')
		.split('\n')
		.flatMap((line) => (line.includes(':') ? [line.slice(0, line.indexOf(':')).trim()] : []));
	return Object.fromEntries(names.map((name) => [name, null]));
}
