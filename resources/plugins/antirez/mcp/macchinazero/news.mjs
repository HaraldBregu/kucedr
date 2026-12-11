const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

const decode = (text) =>
	text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (match, code) =>
		code[0] === '#'
			? String.fromCodePoint(
					code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
				)
			: ENTITIES[code.toLowerCase()]
	);

const field = (item, tag) =>
	decode(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '').trim();

export async function news(url = 'https://macchinazero.com/item/27/rss') {
	const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
	if (!response.ok) throw new Error(`Macchina Zero feed answered ${response.status}.`);
	const xml = await response.text();
	return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => ({
		title: field(item, 'title'),
		author: field(item, 'dc:creator'),
		date: field(item, 'pubDate'),
		link: field(item, 'link'),
		text: decode(
			field(item, 'description')
				.replace(/<br\s*\/?>/gi, '\n')
				.replace(/<[^>]+>/g, '')
		).trim(),
	}));
}
