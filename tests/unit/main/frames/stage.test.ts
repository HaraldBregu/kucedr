import { frameResponse } from '../../../../src/main/frames/response';
import { frameDocuments, stageFrame } from '../../../../src/main/frames/stage';

const ask = (url: string): Response => frameResponse({ url } as Request);

beforeEach(() => frameDocuments.clear());

it('serves a kept document at its own address, cut off from the network', async () => {
	const url = stageFrame('<script>draw()</script>');
	const answer = ask(url);
	await expect(answer.text()).resolves.toBe('<script>draw()</script>');
	expect(answer.headers.get('content-type')).toBe('text/html; charset=utf-8');
	const policy = answer.headers.get('content-security-policy')!;
	expect(policy).toContain("default-src 'none'");
	expect(policy).not.toMatch(/https?:|\*|connect-src|unsafe-eval|'self'/);
});

it('gives the same document the same address, and another one another', () => {
	expect(stageFrame('<p>a</p>')).toBe(stageFrame('<p>a</p>'));
	expect(stageFrame('<p>a</p>')).not.toBe(stageFrame('<p>b</p>'));
});

it('serves nothing it was not given', () => {
	stageFrame('<p>a</p>');
	for (const url of ['kucedr-script://frame/', 'kucedr-script://frame/abc', 'kucedr-script://frame/../../etc/passwd', 'kucedr-script://frame/constructor'])
		expect(ask(url).status).toBe(404);
});

it('refuses a document that is no text or too large', () => {
	expect(() => stageFrame('x'.repeat(5_000_001))).toThrow('Invalid frame document.');
	expect(() => stageFrame({ length: 1 } as never)).toThrow('Invalid frame document.');
	expect(frameDocuments.size).toBe(0);
});

it('lets the oldest documents go first, and not one used again', () => {
	const document = (name: string): string => name + 'x'.repeat(4_999_999);
	const first = stageFrame(document('0'));
	const second = stageFrame(document('1'));
	for (const name of '234567') stageFrame(document(name));
	expect(ask(first).status).toBe(200);
	stageFrame(document('0'));
	const last = stageFrame(document('8'));
	expect([first, second, last].map((url) => ask(url).status)).toEqual([200, 404, 200]);
});
