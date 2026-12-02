import { frameDocuments } from './stage';

// The frame's own policy, sent as a header so the app window's stricter one does not apply to it.
const CSP =
	"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://tile.openstreetmap.org; font-src data:";

export function frameResponse(request: Request): Response {
	const html = frameDocuments.get(new URL(request.url).pathname.replace(/^\/+/, ''));
	if (html === undefined) return new Response(null, { status: 404 });
	return new Response(html, {
		headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP },
	});
}
