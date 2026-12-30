// True for a link that only repeats its own address, such as "foo.py" to "http://foo.py".
export function isBareLink(text: string, href: string): boolean {
	const [shown, target] = [text, href].map((address) =>
		address.trim().replace(/^(?:https?:\/\/|mailto:)/i, '').replace(/\/$/, '')
	);
	return shown === target;
}
