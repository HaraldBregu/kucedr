import { escapeMarkdown } from '../../../src/renderer/src/lib/escape';
import { unescapeMarkdown } from '../../../src/renderer/src/lib/unescape';

it.each([
	'a < b && c > d',
	'C:\\Users\\me',
	'Write &lt; for <',
	'Run `a < b` or `C:\\x`',
	'```\nif (a < b) { \\n }\n```',
	'<script>alert(1)</script>',
	'    <b>indented</b>',
])('gives a typed text back as it was: %s', (text) => {
	expect(unescapeMarkdown(escapeMarkdown(text))).toBe(text);
});

it('leaves no tag for the editor to read as markup, except between code marks', () => {
	expect(escapeMarkdown('<b>x</b> `<b>`')).toBe('&lt;b>x&lt;/b> `<b>`');
	expect(escapeMarkdown('    <b>indented code</b>')).toBe('    &lt;b>indented code&lt;/b>');
});

it('takes off only the marks the editor puts on', () => {
	expect(unescapeMarkdown('\\*not italic\\* and \\d+ and `\\*`')).toBe('*not italic* and \\d+ and `\\*`');
	expect(unescapeMarkdown('a&nbsp;')).toBe('a');
});
