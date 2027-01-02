import { saveCapture } from './browser/record';
import { workspaceScope } from '../../../workspaces/scope';
import { app } from 'electron';
import { z } from 'zod';
import { responseBytes } from '../../../bytes';
import { publicRequest } from '../../../request';
import { leaks } from '../../../shield/leaks';
import { refuse } from '../../../shield/refuse';
import { tool } from '../tool';
import { decodeText } from './decode';
import { stripHidden } from './hidden';

const MAX_CHARS_DEFAULT = 20_000;
const TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 1_000_000;
const TEXT_TYPE = /^text\/|json|xml|javascript/i;
const ENTITIES = new Map([
	['nbsp', ' '],
	['amp', '&'],
	['lt', '<'],
	['gt', '>'],
	['quot', '"'],
	['apos', "'"],
]);

// ponytail: regex-based HTML-to-text; add a readability lib if extraction quality matters
function htmlToText(html: string, xml: boolean): string {
	return stripHidden(
		html
			.replace(/<script[\s\S]*?(?:<\/script>|$)/gi, '')
			.replace(/<style[\s\S]*?(?:<\/style>|$)/gi, '')
			.replace(/<!--[\s\S]*?(?:-->|$)/g, ''),
		xml
	)
		.replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)[^>]*(?:>|$)/gi, '\n')
		.replace(/<[^>]+(?:>|$)/g, '')
		.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
			if (name[0] !== '#') return ENTITIES.get(name) ?? entity;
			const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
			return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
		})
		.replace(/[ \t]+/g, ' ')
		.replace(/\n\s*\n+/g, '\n\n')
		.trim();
}

export const fetchWebPageTool = tool({
	id: 'fetch_web_page',
	category: 'web',
	name: 'Fetch web page',
	description:
		'Fetch an HTTP(S) URL and return its readable text. HTML becomes plain text and JSON is pretty-printed. Use it for static pages and APIs; use use_web_browser when a page needs JavaScript, a sign-in or clicks.',
	readOnly: true,
	inputSchema: z.object({
		url: z.string().url().describe('HTTP(S) URL to fetch.'),
		maxChars: z
			.number()
			.int()
			.min(100)
			.optional()
			.describe(
				`Max characters returned (default ${MAX_CHARS_DEFAULT}); longer content is truncated.`
			),
	}),
	execute: async ({ url, maxChars }, signal) => {
		let current = new URL(url);
		let res: Response;
		for (let hop = 0; ; hop++) {
			if (current.protocol !== 'http:' && current.protocol !== 'https:')
				throw new Error('Invalid URL: must be http or https');
			refuse(current);
			if (leaks(current.toString()))
				throw new Error('Blocked: the address contains a stored key or token.');
			const timeoutSignal = AbortSignal.timeout(TIMEOUT_MS);
			const result = await publicRequest(current.toString(), {
				signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
				headers: {
					Accept: 'text/html, application/json;q=0.9, */*;q=0.1',
					'Accept-Language': 'en-US,en;q=0.9',
					...(app.userAgentFallback ? { 'User-Agent': app.userAgentFallback } : {}),
				},
			});
			res = result.response;
			current = result.url;
			if (res.status >= 300 && res.status < 400) {
				const location = res.headers.get('location');
				if (!location)
					throw new Error(`fetch_web_page failed (${res.status}): missing Location header`);
				if (hop >= MAX_REDIRECTS) throw new Error('fetch_web_page failed: too many redirects');
				current = new URL(location, current);
				continue;
			}
			break;
		}
		if (!res.ok) throw new Error(`fetch_web_page failed (${res.status}): ${res.statusText}`);

		const contentType = res.headers.get('content-type') ?? '';
		if (contentType && !TEXT_TYPE.test(contentType)) {
			await res.body?.cancel();
			throw new Error(`fetch_web_page cannot read ${contentType} content; it only returns text, HTML and JSON.`);
		}
		const { bytes, truncated: bodyTruncated } = await responseBytes(res, MAX_RESPONSE_BYTES);
		const body = decodeText(bytes, contentType);
		// In a sealed case the page as fetched is kept as a capture, with its record and hash.
		const workspace = workspaceScope.getStore();
		if (workspace?.case)
			await saveCapture(
				'source',
				Buffer.from(bytes).toString('base64'),
				{ url: current.toString(), title: '', route: 'direct', workspace: workspace.id },
				undefined,
				signal
			);

		let text = body;
		if (/html/i.test(contentType)) {
			text = htmlToText(body, /xhtml/i.test(contentType));
		} else if (contentType.includes('application/json')) {
			try {
				text = JSON.stringify(JSON.parse(body), null, 2);
			} catch {
				text = body;
			}
		}

		const limit = maxChars ?? MAX_CHARS_DEFAULT;
		const truncated = bodyTruncated || text.length > limit;
		if (truncated) text = text.slice(0, limit);

		return JSON.stringify({
			url,
			finalUrl: current.toString(),
			status: res.status,
			contentType,
			truncated,
			text,
		});
	},
});
