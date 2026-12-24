const ADDRESS = /(?:https?:\/\/|www\.)[^\s)\]>"']+/i;
const DOMAIN = /^[^\s/?#]+\.(?!(?:[cm]?[jt]sx?|md|py|rs|sh|go|json|html?|css|txt|ya?ml|toml|pdf|csv|sql|java)$)\p{L}{2,}(?:[:/?#]\S*)?$/iu;

export function otherHost(label: string, href: string): string | undefined {
	const text = label.trim();
	const address = ADDRESS.exec(text)?.[0] ?? (DOMAIN.test(text) ? text : undefined);
	if (!address) return undefined;
	try {
		const [shown, real] = [/^https?:/i.test(address) ? address : `https://${address}`, href].map((url) =>
			new URL(url).host.replace(/^www\./, '')
		);
		return shown === real ? undefined : real || undefined;
	} catch {
		return undefined;
	}
}
