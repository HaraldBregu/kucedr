const ATTRIBUTE = /([^\s"'=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

export function tags(html: string, name: string): Map<string, string>[] {
	const tag = new RegExp(String.raw`<${name}\b((?:[^<>"']|"[^"]*"|'[^']*')*)>`, 'gi');
	return [...html.matchAll(tag)].map(([, body]) => {
		const attributes = new Map<string, string>();
		for (const [, key, ...values] of body.matchAll(ATTRIBUTE)) {
			const attribute = key.toLowerCase();
			if (!attributes.has(attribute))
				attributes.set(attribute, values.find((value) => value !== undefined) ?? '');
		}
		return attributes;
	});
}
