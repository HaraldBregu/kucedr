export const FEEDS = [
	'frontpage',
	'newest',
	'newcomments',
	'bestcomments',
	'ask',
	'show',
	'polls',
	'classic',
	'best',
	'invited',
	'pool',
	'active',
	'launches',
	'jobs',
	'whoishiring',
	'whoishiring/jobs',
	'whoishiring/hired',
	'whoishiring/freelance',
	'replies',
	'submitted',
	'threads',
	'user',
	'favorites',
	'item',
];

const PARAMS = ['q', 'id', 'author', 'points', 'comments', 'count', 'search_attrs'];

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

const text = (html) =>
	html
		.replace(/<\/p>|<br\s*\/?>/gi, '\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (match, code) =>
			code[0] === '#'
				? String.fromCodePoint(
						code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
					)
				: ENTITIES[code.toLowerCase()]
		)
		.trim();

export async function feed({ feed: name = 'frontpage', ...options } = {}, base = 'https://hnrss.org') {
	if (!FEEDS.includes(name)) throw new Error(`Unknown feed "${name}". Use one of: ${FEEDS.join(', ')}.`);
	const query = new URLSearchParams();
	for (const key of PARAMS) if (options[key] != null && options[key] !== '') query.set(key, options[key]);
	const response = await fetch(`${base}/${name}.jsonfeed?${query}`, { signal: AbortSignal.timeout(15000) });
	if (!response.ok) throw new Error(`Hacker News feed answered ${response.status}.`);
	const { items } = await response.json();
	return (items ?? []).map((item) => ({
		title: item.title,
		author: item.author?.name,
		date: item.date_published,
		link: item.url,
		discussion: item.external_url,
		text: text(item.content_html ?? ''),
	}));
}
