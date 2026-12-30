import { Marked, marked } from 'marked';

const LOCKED = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">`;
const PASSIVE = `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'">`;
const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const literal = new Marked({
	breaks: true,
	renderer: { html: (token) => escape(token.raw), image: (token) => escape(token.raw) },
});

export function html(title: string, markdown: string, locked = false): string {
	const body = locked
		? literal.parse(markdown, { async: false })
		: marked.parse(markdown, { async: false });
	return `<!doctype html><html><head><meta charset="utf-8">${locked ? LOCKED : PASSIVE}<title>${escape(title)}</title><style>body{font-family:-apple-system,system-ui,sans-serif;line-height:1.6;max-width:760px;margin:2rem auto;padding:0 1rem;color:#111}a{color:#2563eb}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:4px 8px;text-align:left}pre{background:#f4f4f5;padding:8px;border-radius:6px;overflow:auto}img{max-width:100%}</style></head><body>${body}</body></html>`;
}
