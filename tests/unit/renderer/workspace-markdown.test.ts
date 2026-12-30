import { inlineImages } from '../../../src/renderer/src/pages/workspace/Inline';
import { separateImages } from '../../../src/renderer/src/pages/workspace/Images';
import { label } from '../../../src/renderer/src/pages/workspace/Label';
import { rawOnly } from '../../../src/renderer/src/pages/workspace/Raw';
import { workspaceResourceUrl } from '../../../src/renderer/src/pages/workspace/Resource';
import { markdownShape } from '../../../src/renderer/src/pages/workspace/Shape';
import { active } from '../../../src/renderer/src/spaces/active';

jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));

describe('documents the Text view would damage', () => {
	it.each([
		['front matter', '---\ntitle: Note\n---\n\nText'],
		['TOML front matter', '+++\ntitle = "Note"\n+++\n'],
		['front matter with Windows line ends', '---\r\ntitle: Note\r\n---\r\n'],
		['an HTML tag', 'Text with <br> in it'],
		['an HTML block', '<details open>\n<summary>More</summary>\n</details>'],
		['a comment', 'Text\n\n<!-- keep me -->'],
		['a footnote', 'Text[^1]\n\n[^1]: Note'],
		['a wiki link', 'See [[Other note]]'],
		['a linked image', '[![logo](logo.png)](https://example.com)'],
		['an alert', '> [!NOTE]\n> Careful'],
		['a fence of tildes', '~~~\ncode\n~~~'],
		['a fence of four marks around code that needs three', '````\ncode\n````'],
		['a fence in a list that nothing closes', '- ```\n  code'],
		['a fence in a quote that ends without closing', '> ```\n> code\n\nText'],
		['tabs in the code of a list', '- one\n\n  ```\n  a\tb\n  ```'],
		['tabs in the code of a list in a quote', '> - one\n>\n>   ```\n>   a\tb\n>   ```'],
		['a line break outside a table', 'one<br>two'],
		['an underline with a class', '<u class="x">one</u>'],
		['an unused link definition', 'Text\n\n[site]: https://example.com'],
		['a formula with commands', 'So $\\frac{1}{2}$ is half'],
		['an image inside a sentence', 'Look ![a](a.png) here'],
	])('are read-only there: %s', (_name, markdown) => {
		expect(rawOnly(markdown)).toBe(true);
	});

	it.each([
		['plain text', '# Title\n\nSome *text* and `code`.\n\n- one\n- two'],
		['a rule at the top', '---\n\nText\n\n---\n'],
		['HTML inside code', 'Use `<br>` or:\n\n```html\n<!-- hi --><div>\n```'],
		['a comparison', 'a < b and b > c'],
		['a web address', 'See <https://example.com>'],
		['an image of its own', 'Text\n\n![a](a.png)\n\nMore'],
		['a used link definition', 'See [site].\n\n[site]: https://example.com'],
		['prices', 'It costs $5 or $6'],
		['a fence of four marks around one of three', '````\n```\n````'],
		['a fence in a list', '- ```\n  code <b>\n  ```'],
		['tabs in code of its own and in a quote', '```\na\tb\n```\n\n> ```\n> a\tb\n> ```'],
		['underline', 'Some <u>**bold** text</u>'],
		['a line break in a table cell', '| a |\n| --- |\n| one<br>two |'],
	])('can be edited there: %s', (_name, markdown) => {
		expect(rawOnly(markdown)).toBe(false);
	});
});

describe('the shape of a document', () => {
	it('is the same however the same content is written', () => {
		expect(markdownShape('* one\n* two\n\n__bold__')).toBe(markdownShape('- one\n- two\n\n**bold**'));
		expect(markdownShape('A line\nthat wraps')).toBe(markdownShape('A line that wraps'));
		expect(markdownShape('<u>a</u>**<u>b</u>**')).toBe(markdownShape('<u>a**b**</u>'));
		expect(markdownShape('|a|b|\n|-|-|\n|1|2 \\| 3|')).toBe(markdownShape('| a | b |\n| --- | --- |\n| 1 | 2 \\| 3 |'));
	});

	it.each([
		['a lost word', 'one two', 'one'],
		['lost emphasis', 'one **two**', 'one two'],
		['another link', '[a](https://a.example)', '[a](https://b.example)'],
		['spaces in code', '`a  b`', '`a b`'],
		['a changed block of code', '```\na\n  b\n```', '```\na\nb\n```'],
		['two paragraphs made one', 'one\n\ntwo', 'one two'],
		['a lost cell beyond the header of a table', '| a | b |\n| --- | --- |\n| 1 | 2 | 3 |', '| a | b |\n| --- | --- |\n| 1 | 2 |'],
	])('differs for %s', (_name, before, after) => {
		expect(markdownShape(before)).not.toBe(markdownShape(after));
	});
});

it('gives an image a paragraph of its own, but not in code', () => {
	expect(separateImages('Text\n![a](a.png)\nMore')).toBe('Text\n\n![a](a.png)\n\nMore');
	expect(separateImages('```\nText\n![a](a.png)\n```')).toBe('```\nText\n![a](a.png)\n```');
	expect(separateImages('![a](a.png)\n- item')).toBe('![a](a.png)\n- item');
	expect(separateImages('- one\n\n  ```\n  Text\n  ![a](a.png)\n  ```')).toBe('- one\n\n  ```\n  Text\n  ![a](a.png)\n  ```');
});

it.each([
	['shot', 'shot'],
	['shot [draft]', 'shot draft'],
	['one\r\n  two', 'one two'],
	['C:\\', 'C:'],
	['a \\[b\\]', 'a \\[b\\]'],
])('makes the description %j fit between square brackets', (text, fitting) => {
	expect(label(text)).toBe(fitting);
	expect(label(fitting)).toBe(fitting);
});

describe('the address of a file next to a document', () => {
	afterEach(() => {
		active.id = 'default';
	});

	it('stays inside the workspace', () => {
		expect(workspaceResourceUrl('notes/day.md', 'img/a b.png')).toBe('local-resource://agent/notes/img/a%20b.png');
		expect(workspaceResourceUrl('notes/day.md', '../../../../etc/passwd')).toBe('local-resource://agent/etc/passwd');
		expect(workspaceResourceUrl('notes\\day.md', 'a.png')).toBe('local-resource://agent/notes/a.png');
	});

	it('is right for a folder with a percent sign, and for a link that already escapes one', () => {
		expect(workspaceResourceUrl('100% done/day.md', 'a.png')).toBe('local-resource://agent/100%25%20done/a.png');
		expect(workspaceResourceUrl('50%25/day.md', '20%25.png')).toBe('local-resource://agent/50%2525/20%25.png');
	});

	it('names the open workspace, and leaves web addresses alone', () => {
		active.id = 'case-1';
		expect(workspaceResourceUrl('day.md', 'a.png')).toBe('local-resource://agent/a.png?workspace=case-1');
		expect(workspaceResourceUrl('day.md', 'https://example.com/a.png')).toBe('https://example.com/a.png');
	});
});

describe('pictures put into an exported document', () => {
	const readWorkspaceAsset = jest.fn();

	beforeEach(() => {
		readWorkspaceAsset.mockReset().mockResolvedValue({ data: new Uint8Array([1, 2, 3]), mimeType: 'image/png' });
		Object.assign(window, { agent: { readWorkspaceAsset } });
	});

	it('are the local ones only, each read once', async () => {
		const result = await inlineImages('notes/day.md', '![a](a%20b.png "T") ![b](https://example.com/b.png) ![a](a%20b.png)');
		expect(result).toBe('![a](data:image/png;base64,AQID "T") ![b](https://example.com/b.png) ![a](data:image/png;base64,AQID)');
		expect(readWorkspaceAsset.mock.calls).toEqual([['notes/a b.png']]);
	});

	it('are read from a folder with a percent sign', async () => {
		await inlineImages('100% done/day.md', '![a](50%25.png)');
		expect(readWorkspaceAsset.mock.calls).toEqual([['100% done/50%.png']]);
	});

	it('are left as links when they are no picture, too large or gone', async () => {
		const markdown = '![a](keys.txt) ![b](big.png) ![c](gone.png)';
		readWorkspaceAsset.mockImplementation(async (path: string) => {
			if (path === 'gone.png') throw new Error('gone');
			return { data: { length: 2 * 1024 * 1024 + 1 }, mimeType: 'image/png' };
		});
		expect(await inlineImages('day.md', markdown)).toBe(markdown);
		expect(readWorkspaceAsset).not.toHaveBeenCalledWith('keys.txt');
	});
});
