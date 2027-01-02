import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { rangeResponse } from '../../../src/main/range';

const folder = mkdtempSync(path.join(tmpdir(), 'kucedr-range-'));
const file = path.join(folder, 'song.mp3');
writeFileSync(file, '0123456789');
afterAll(() => rmSync(folder, { recursive: true, force: true }));

it.each([
	['bytes=2-4', '234', 'bytes 2-4/10'],
	['bytes=7-', '789', 'bytes 7-9/10'],
	['bytes=-3', '789', 'bytes 7-9/10'],
	['bytes=-30', '0123456789', 'bytes 0-9/10'],
	[' bytes=8-100 ', '89', 'bytes 8-9/10'],
])('serves the part a player asks for with %s', async (header, body, range) => {
	const response = await rangeResponse(file, header);

	expect(response?.status).toBe(206);
	expect(await response?.text()).toBe(body);
	expect(Object.fromEntries(response?.headers ?? [])).toMatchObject({ 'content-range': range, 'content-length': String(body.length), 'content-type': 'audio/mpeg' });
});

it('refuses a part past the end and leaves other requests to the whole file', async () => {
	for (const header of ['bytes=10-', 'bytes=5-2']) {
		const response = await rangeResponse(file, header);
		expect([response?.status, response?.headers.get('content-range')]).toEqual([416, 'bytes */10']);
	}
	for (const header of ['bytes=-', 'bytes=0-1,4-5', 'items=0-1', 'bytes=a-b']) await expect(rangeResponse(file, header)).resolves.toBeNull();
});
