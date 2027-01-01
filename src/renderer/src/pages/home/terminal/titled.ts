// What the name given to a session is kept under, beside those of its terminals: a session has the id of one of them.
export function titled(group: string): string {
	return `session:${group}`;
}
