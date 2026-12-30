import { head } from '../../../../../src/main/agent/tools/core/head';
import { MAX_BYTES, MAX_LINES } from '../../../../../src/main/agent/tools/core/limit';
import { tail } from '../../../../../src/main/agent/tools/core/tail';

const lines = (count: number, text = ''): string => Array.from({ length: count }, (_, index) => `${index + 1}${text}`).join('\n');

it('leaves text within both limits as it is', () => {
	const text = lines(MAX_LINES);
	expect(head(text)).toEqual({ content: text, lines: MAX_LINES, total: MAX_LINES, cut: false });
	expect(tail(text)).toEqual({ content: text, lines: MAX_LINES, total: MAX_LINES, cut: false });
	expect(tail('')).toEqual({ content: '', lines: 1, total: 1, cut: false });
});

it('keeps the first lines at the head and the last at the tail', () => {
	const text = lines(MAX_LINES + 10);
	expect(head(text)).toEqual({ content: lines(MAX_LINES), lines: MAX_LINES, total: MAX_LINES + 10, cut: true });
	const end = tail(text);
	expect(end).toMatchObject({ lines: MAX_LINES, total: MAX_LINES + 10, cut: true });
	expect(end.content.split('\n').at(0)).toBe('11');
	expect(end.content.split('\n').at(-1)).toBe(`${MAX_LINES + 10}`);
});

it('counts bytes, not characters, and cuts between lines', () => {
	const text = lines(100, 'è'.repeat(1_000));
	for (const part of [head(text), tail(text)]) {
		expect(Buffer.byteLength(part.content)).toBeLessThanOrEqual(MAX_BYTES);
		expect(Buffer.byteLength(part.content)).toBeGreaterThan(MAX_BYTES - 2_100);
		expect(part.content.split('\n')).toHaveLength(part.lines);
		for (const line of part.content.split('\n')) expect(line).toMatch(/^\d+è{1000}$/);
	}
});

it('keeps the end of one line that is too long, without a broken character', () => {
	const { content, lines: kept, cut } = tail(`start${'è'.repeat(MAX_BYTES)}x`);
	expect({ kept, cut }).toEqual({ kept: 1, cut: true });
	expect(content).toMatch(/^è+x$/);
	expect(Buffer.byteLength(content)).toBeGreaterThan(MAX_BYTES - 3);
});
