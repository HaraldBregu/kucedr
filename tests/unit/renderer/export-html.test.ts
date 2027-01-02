import { html } from '../../../src/renderer/src/lib/html';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));

const page = (text: string): Document => new DOMParser().parseFromString(text, 'text/html');

it('writes the title as text, whatever it holds', () => {
	const exported = page(html('</title><script>alert(1)</script>', 'Hello'));
	expect(exported.title).toBe('</title><script>alert(1)</script>');
	expect(exported.querySelector('script')).toBeNull();
});

it('keeps the markup of a document of the user and lets no script in it run', () => {
	const exported = page(html('Note', '**bold** <mark>x</mark> ![a](https://example.com/a.png)'));
	expect(exported.querySelector('strong')?.textContent).toBe('bold');
	expect(exported.querySelector('mark')?.textContent).toBe('x');
	expect(exported.querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.png');
	expect(exported.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toBe("script-src 'none'; object-src 'none'");
});

it('writes markup and pictures of a chat as text and lets the page load nothing', () => {
	const exported = page(html('Chat', '**bold**\n\n<img src=x onerror=alert(1)>\n\n![a](https://example.com/a.png?chat=secret)', true));
	expect(exported.querySelector('strong')?.textContent).toBe('bold');
	expect(exported.querySelector('img')).toBeNull();
	expect(exported.body.textContent).toContain('<img src=x onerror=alert(1)>');
	expect(exported.body.textContent).toContain('![a](https://example.com/a.png?chat=secret)');
	expect(exported.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toMatch(/^default-src 'none'/);
});
