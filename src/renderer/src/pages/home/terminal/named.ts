// The name of the program a command line starts, without the variables and the folder before it and what it is given.
export function named(command: string): string | undefined {
	return /^(?:\w+=(?:"[^"]*"|'[^']*'|[^\s"'])*\s+)*(?:\S*[\\/])?([\w-]+)/.exec(command)?.[1];
}
