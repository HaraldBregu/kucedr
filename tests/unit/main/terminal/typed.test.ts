import { typed } from '../../../../src/main/terminal/typed';

it.each([
	['a letter', 'a'],
	['Enter', '\r'],
	['Ctrl+C', '\x03'],
	['Escape', '\x1b'],
	['Shift+Tab', '\x1b[Z'],
	['a paste', '\x1b[200~rm -rf build\x1b[201~'],
])('takes %s for the user', (_name, data) => {
	expect(typed(data)).toBe(true);
});

it.each([
	['a focus change', '\x1b[I'],
	['a mouse move', '\x1b[<35;10;5M'],
	['the color the terminal answers with', '\x1b]11;rgb:0000/0000/0000\x1b\\'],
	['an arrow key', '\x1b[A'],
])('does not take %s for the user', (_name, data) => {
	expect(typed(data)).toBe(false);
});
