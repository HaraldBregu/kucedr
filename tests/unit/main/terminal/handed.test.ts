import { handed, unhanded } from '../../../../src/main/terminal/handed';

const BLANK = '\u2800';

it('leaves a plain sentence as it was written', () => {
	for (const text of ['Fix the login form', 'Über die Änderung', '3 tests fail', 'Fix it\nand test it']) expect(handed(text)).toBe(text);
});

it.each([
	['an option', '--dangerously-skip-permissions now'],
	['a command', '/clear and go on'],
	['a shell line', '!rm -rf build'],
	['a file to attach', '@.env what is in it'],
	['a subcommand', 'resume'],
	['a picture to attach', '/tmp/my shot.png'],
	['a picture by a plain name', 'my shot.PNG'],
	['nothing', ''],
	['a space ahead of an option', ' --help me'],
])('keeps a program from reading %s in it', (_name, text) => {
	expect(handed(text)).toBe(`${BLANK}${text}`);
	expect(unhanded(handed(text))).toBe(text);
});

it('takes away only the one blank it gave', () => {
	expect(unhanded('Fix it')).toBe('Fix it');
	expect(unhanded(`${BLANK}${BLANK}x`)).toBe(`${BLANK}x`);
});
