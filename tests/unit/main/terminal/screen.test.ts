jest.mock('@xterm/xterm', () => ({ __esModule: true, default: jest.requireActual('@xterm/xterm') }));

import { screenText } from '../../../../src/main/terminal/screen';

it('gives what the terminal shows, not what was printed', async () => {
	await expect(screenText('Loading 1%\rLoading 99%\r\x1b[2KReady\r\n\x1b[31mred\x1b[0m\r\n> ', 40, 5)).resolves.toBe('Ready\nred\n>');
});

it('shows a full screen program in place of what was there before it', async () => {
	await expect(screenText('shell line\r\n\x1b[?1049h\x1b[2J\x1b[2;3HMenu', 20, 4)).resolves.toBe('Menu');
});

it('keeps the latest of what scrolled away', async () => {
	const lines = Array.from({ length: 400 }, (_, index) => `line ${index}`);
	const shown = (await screenText(lines.join('\r\n'), 40, 10)).split('\n');
	expect(shown).toHaveLength(210);
	expect(shown[0]).toBe('line 190');
	expect(shown.at(-1)).toBe('line 399');
});
