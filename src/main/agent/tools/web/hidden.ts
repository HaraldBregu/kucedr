const TAG = /<(\/?)([a-z][^\s/>]*)((?:[^>"']|"[^"]*(?:"|$)|'[^']*(?:'|$))*)(?:>|$)/gi;
const ATTRIBUTE = /([^\s"'=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const PARAGRAPH = new Set(['p']);
const FOREIGN = new Set(['svg', 'math']);
const BREAKS = new Set(
	'address article aside blockquote center dd details dialog dir div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr li main menu nav ol p pre search section summary table ul'.split(' ')
);
const PARTS = new Set('caption table tbody td tfoot th thead tr'.split(' '));
const SCOPE = new Set('caption object table td template th'.split(' '));
const BLOCK = new Set([
	...BREAKS,
	...PARTS,
	...SCOPE,
	...'body button foreignobject head html iframe math noscript select svg textarea'.split(' '),
]);
const DEPTH_MAX = 200;
// The elements a start tag ends when their end tags were left out, and the ones that search does not leave.
const ENDS = new Map(
	[
		['li', 'li', 'ul ol menu template'],
		['dt dd', 'dt dd', 'dl template'],
		['option', 'option', 'optgroup select datalist template'],
		['optgroup', 'option optgroup', 'select template'],
		['td th', 'td th', 'tr table template'],
		['tr', 'tr', 'table template'],
		['tbody thead tfoot', 'tr tbody thead tfoot', 'table template'],
	].flatMap(([names, ended, stops]) =>
		names.split(' ').map((name) => [name, [new Set(ended.split(' ')), new Set(stops.split(' '))]] as const)
	)
);
const END = String.raw`\s*(?:!important\s*)?(?:;|$)`;
const NONE = new RegExp(
	String.raw`(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|opacity\s*:\s*(?:0*\.)?0+%?${END}|font-size\s*:\s*(?:0*\.)?0+[a-z%]*${END}|(?:left|top|right|text-indent|margin-left|margin-top)\s*:\s*-(?:\d{4,}|\d{3,}(?:\.\d+)?(?:r?em|v[wh]|%)))`,
	'i'
);
const ZERO = new RegExp(String.raw`(?:^|;)\s*(?:max-)?(?:width|height)\s*:\s*(?:0*\.)?0+[a-z%]*${END}`, 'i');
const CLIP = /(?:^|;)\s*overflow(?:-[xy])?\s*:\s*(?:hidden|clip)/i;

// Follows the open elements as a browser does, so an element without an end tag ends where its parent or the next item does.
export function stripHidden(html: string, xml = false): string {
	let text = '';
	let from = 0;
	let skip: number | undefined;
	const open: string[] = [];
	const find = (names: ReadonlySet<string>, stops: ReadonlySet<string>): number => {
		for (let at = open.length - 1; at >= 0 && at >= open.length - DEPTH_MAX; at--) {
			if (names.has(open[at])) return at;
			if (stops.has(open[at])) return -1;
		}
		return -1;
	};
	const end = (names: ReadonlySet<string>, stops: ReadonlySet<string>): boolean => {
		const at = find(names, stops);
		if (at !== -1) open.length = at;
		return at !== -1;
	};
	for (const match of html.matchAll(TAG)) {
		const [tag, closing, rawName, attributes] = match;
		const name = rawName.toLowerCase();
		if (closing) {
			if (name === 'template') end(new Set([name]), new Set());
			else if (PARTS.has(name)) end(new Set([name]), new Set(['table', 'template']));
			else end(new Set([name]), BLOCK.has(name) ? SCOPE : BLOCK);
		} else if (!xml) {
			const ends = ENDS.get(name);
			while (ends && end(...ends));
			while (BREAKS.has(name) && end(PARAGRAPH, SCOPE));
		}
		if (skip !== undefined && open.length <= skip) {
			from = match.index + (closing && open.length === skip ? tag.length : 0);
			skip = undefined;
		}
		if (closing || VOID.has(name)) continue;
		let hidden = name === 'template';
		let aria = false;
		let read = 0;
		for (const attribute of attributes.matchAll(ATTRIBUTE)) {
			const [part, key, ...values] = attribute;
			const value = values.find((entry) => entry !== undefined) ?? '';
			const label = key.toLowerCase();
			read = attribute.index + part.length;
			if (label === 'aria-hidden' && value.trim().toLowerCase() === 'true') aria = true;
			if (
				label === 'hidden' ||
				(label === 'style' && (NONE.test(value) || (ZERO.test(value) && CLIP.test(value))))
			)
				hidden = true;
		}
		const empty = attributes.endsWith('/') && read < attributes.length;
		if (empty && (xml || FOREIGN.has(name) || find(FOREIGN, BLOCK) !== -1)) continue;
		open.push(name);
		if (skip !== undefined || !(hidden || (aria && !empty))) continue;
		text += html.slice(from, match.index);
		skip = open.length - 1;
	}
	return skip === undefined ? text + html.slice(from) : text;
}
