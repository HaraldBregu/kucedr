import { pressed } from '../../../../src/shared/pressed';

const keys = { control: false, meta: false, shift: false, alt: false };
const press = (key: string, code: string, held: Partial<typeof keys> = {}, mac = true) => pressed({ key, code, ...keys, ...held }, mac);

it('uses Cmd on a Mac and Ctrl elsewhere', () => {
	expect(press('t', 'KeyT', { meta: true })?.id).toBe('browserNewTab');
	expect(press('t', 'KeyT', { control: true })).toBeUndefined();
	expect(press('t', 'KeyT', { control: true }, false)?.id).toBe('browserNewTab');
	expect(press('t', 'KeyT', { meta: true }, false)).toBeUndefined();
	expect(press('Tab', 'Tab', { control: true })?.id).toBe('browserNextTab');
});

it('takes a shortcut only with exactly its keys', () => {
	expect(press('t', 'KeyT')).toBeUndefined();
	expect(press('T', 'KeyT', { meta: true, shift: true })?.id).toBe('browserReopenTab');
	expect(press('t', 'KeyT', { meta: true, alt: true })).toBeUndefined();
	expect(press('t', 'KeyT', { meta: true, control: true })).toBeUndefined();
});

it('follows the letters on the keys, and their place where the letters are not Latin', () => {
	expect(press('t', 'KeyK', { meta: true })?.id).toBe('browserNewTab');
	expect(press('k', 'KeyT', { meta: true })).toBeUndefined();
	expect(press('е', 'KeyT', { meta: true })?.id).toBe('browserNewTab');
});

it('selects a tab by its number, also where numbers need another key', () => {
	expect(press('3', 'Digit3', { meta: true })).toEqual({ id: 'browserSelectTab', target: 'tab', digit: 3 });
	expect(press('3', 'Numpad3', { meta: true })?.digit).toBe(3);
	expect(press('"', 'Digit3', { meta: true })?.digit).toBe(3);
	expect(press('PageDown', 'Numpad3', { meta: true })).toBeUndefined();
	expect(press('0', 'Digit0', { meta: true })?.id).toBe('browserZoomReset');
});

it('zooms with plus and minus however they are typed', () => {
	for (const [key, held] of [['+', { shift: true }], ['=', {}], ['+', {}]] as const) expect(press(key, 'Equal', { meta: true, ...held })?.id).toBe('browserZoomIn');
	expect(press('-', 'Minus', { meta: true })?.id).toBe('browserZoomOut');
});
