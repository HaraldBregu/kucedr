import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('../../../../../src/main/shared/user_data_location', () => {
	const real = jest.requireActual<typeof fs>('node:fs');
	const directory = real.realpathSync(
		real.mkdtempSync(jest.requireActual<typeof path>('node:path').join(jest.requireActual<typeof os>('node:os').tmpdir(), 'kucedr-files-'))
	);
	return { userDataLocation: () => directory };
});

import { captureFiles } from '../../../../../src/main/agent/history/capture';
import { recordFileOperation } from '../../../../../src/main/agent/history/record';
import type { FileHistory } from '../../../../../src/main/agent/history/types';
import { authorizedPaths } from '../../../../../src/main/agent/permissions/access';
import { captureAccess } from '../../../../../src/main/agent/permissions/capture_access';
import { editTool } from '../../../../../src/main/agent/tools/core/edit';
import { MAX_BYTES, MAX_LINES } from '../../../../../src/main/agent/tools/core/limit';
import { applyPatchTool } from '../../../../../src/main/agent/tools/core/patch';
import { readTool } from '../../../../../src/main/agent/tools/core/read';
import type { Tool } from '../../../../../src/main/agent/types';
import { userDataLocation } from '../../../../../src/main/shared/user_data_location';

const root = path.join(userDataLocation(), 'workspace');
const at = (name: string): string => path.join(root, name);
const put = (name: string, text: string | Buffer): void => {
	fs.mkdirSync(path.dirname(at(name)), { recursive: true });
	fs.writeFileSync(at(name), text);
};
const text = (name: string): string => fs.readFileSync(at(name), 'utf8');
const run = (tool: Tool, input: Record<string, unknown>): Promise<unknown> => {
	const { read = [], write = [] } = tool.access!(input);
	return authorizedPaths.run(captureAccess([...read, ...write]), async () => tool.run(input));
};
const patch = (...lines: string[]): Promise<unknown> =>
	run(applyPatchTool, { input: ['*** Begin Patch', ...lines, '*** End Patch'].join('\n') });

beforeEach(() => fs.mkdirSync(root, { recursive: true }));
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
afterAll(() => fs.rmSync(userDataLocation(), { recursive: true, force: true }));

describe('patch', () => {
	it('adds, changes, moves and deletes files in one call and lists them', async () => {
		put('a.txt', 'one\ntwo\nthree\n');
		put('b.txt', 'left\n');
		put('c.txt', 'gone\n');
		await expect(
			patch('*** Add File: new/n.txt', '+first', '+', '*** Update File: a.txt', '@@', ' one', '-two', '+2', '*** Update File: b.txt', '*** Move to: moved/b.txt', '@@', '-left', '+right', '*** Delete File: c.txt')
		).resolves.toEqual({ summary: [`A ${at('new/n.txt')}`, `M ${at('a.txt')}`, `M ${at('moved/b.txt')}`, `D ${at('c.txt')}`].join('\n') });
		expect([text('new/n.txt'), text('a.txt'), text('moved/b.txt')]).toEqual(['first\n\n', 'one\n2\nthree\n', 'right\n']);
		expect([fs.existsSync(at('b.txt')), fs.existsSync(at('c.txt'))]).toEqual([false, false]);
	});

	it('changes no file when one part of it does not fit', async () => {
		put('a.txt', 'one\n');
		put('b.txt', 'left\n');
		await expect(patch('*** Add File: n.txt', '+new', '*** Update File: a.txt', '@@', '-one', '+1', '*** Update File: b.txt', '@@', '-wrong', '+right')).rejects.toThrow(
			`Failed to find expected lines in ${at('b.txt')}:\nwrong`
		);
		await expect(patch('*** Update File: a.txt', '@@', '-one', '+1', '*** Delete File: gone.txt')).rejects.toThrow('File to delete does not exist');
		await expect(patch('*** Update File: gone.txt', '@@', '-one', '+1')).rejects.toThrow('File to update does not exist');
		expect([text('a.txt'), text('b.txt'), fs.existsSync(at('n.txt'))]).toEqual(['one\n', 'left\n', false]);
	});

	it('finds the place by its context when the same lines come twice', async () => {
		put('a.js', 'function a() {\n\treturn 1;\n}\nfunction b() {\n\treturn 1;\n}\n');
		await patch('*** Update File: a.js', '@@ function b() {', '-\treturn 1;', '+\treturn 2;');
		expect(text('a.js')).toBe('function a() {\n\treturn 1;\n}\nfunction b() {\n\treturn 2;\n}\n');
		await expect(patch('*** Update File: a.js', '@@ function c() {', '-\treturn 1;')).rejects.toThrow("Failed to find context 'function c() {'");
	});

	it('changes several places of a file from top to bottom', async () => {
		put('a.txt', 'x\na\nx\nb\nx\n');
		await patch('*** Update File: a.txt', '@@', ' a', '-x', '+y', '@@', ' b', '-x', '+z', '@@', '+end', '*** End of File');
		expect(text('a.txt')).toBe('x\na\ny\nb\nz\nend\n');
	});

	it('keeps line endings, the byte order mark and a missing last line end', async () => {
		put('win.txt', '\uFEFFone\r\ntwo\r\nthree');
		await patch('*** Update File: win.txt', '@@', ' one', '-two', '+2', '+2b');
		expect(text('win.txt')).toBe('\uFEFFone\r\n2\r\n2b\r\nthree');
	});

	it('leaves the spaces of the lines it does not change as they are', async () => {
		put('a.txt', '\tone  \ntwo\n');
		await patch('*** Update File: a.txt', '@@', ' one', '-two', '+2');
		expect(text('a.txt')).toBe('\tone  \n2\n');
	});

	it('names every file it reads or writes, so each is asked for', () => {
		const input = '*** Begin Patch\n*** Update File: a.txt\n*** Move to: ../out.txt\n@@\n-a\n+b\n*** Delete File: b.txt\n*** Add File: c.txt\n+c\n*** End Patch';
		expect(applyPatchTool.access!({ input })).toEqual({ read: [at('a.txt')], write: [at('a.txt'), path.join(root, '..', 'out.txt'), at('b.txt'), at('c.txt')] });
	});

	it.each([
		['*** Update File: a.txt\n@@\n-a\n*** End Patch', "must be '*** Begin Patch'"],
		['*** Begin Patch\n*** Delete File: a.txt', "must be '*** End Patch'"],
		['*** Begin Patch\n*** End Patch', 'no file hunks'],
		['*** Begin Patch\n*** Rename File: a.txt\n*** End Patch', 'not a valid hunk header'],
		['*** Begin Patch\n*** Update File: a.txt\n*** End Patch', "'a.txt' is empty"],
		['*** Begin Patch\n*** Update File: a.txt\n@@\n*** End Patch', 'does not contain any lines'],
		['*** Begin Patch\n*** Update File: a.txt\n@@\nplain\n*** End Patch', "line 3: Unexpected line found in update hunk: 'plain'"],
	])('refuses the malformed patch %j', (input, message) => {
		expect(() => applyPatchTool.access!({ input })).toThrow(message);
	});
});

describe('edit', () => {
	const replace = (input: Record<string, unknown>) => run(editTool(), { path: 'a.txt', ...input });

	it('makes several changes against the file as it was before the call', async () => {
		put('a.txt', 'one two three');
		await replace({ edits: [{ oldText: 'three', newText: 'one' }, { oldText: 'one', newText: 'two' }] });
		expect(text('a.txt')).toBe('two two one');
	});

	it.each([
		['text that is not there', { oldText: 'four', newText: '4' }, 'oldText was not found'],
		['text that comes twice', { oldText: 'o', newText: '0' }, 'matched 2 places'],
		['changes that overlap', { edits: [{ oldText: 'one tw', newText: '1' }, { oldText: 'two', newText: '2' }] }, 'edits[0].oldText and edits[1].oldText overlap'],
		['one wrong change among right ones', { edits: [{ oldText: 'one', newText: '1' }, { oldText: 'four', newText: '4' }] }, 'edits[1].oldText was not found'],
		['no new text', { oldText: 'one' }, 'edit needs path and edits'],
	])('changes nothing for %s', async (_what, input, message) => {
		put('a.txt', 'one two');
		await expect(replace(input)).rejects.toThrow(message);
		expect(text('a.txt')).toBe('one two');
	});

	it('keeps Windows line endings whichever the model wrote', async () => {
		put('a.txt', 'one\r\ntwo\r\nthree\r\n');
		await replace({ edits: [{ oldText: 'one\ntwo', newText: '1\n2' }, { oldText: 'three\r\n', newText: '3\r\n4\r\n' }] });
		expect(text('a.txt')).toBe('1\r\n2\r\n3\r\n4\r\n');
	});

	it('writes no text over a file that is not text', async () => {
		put('a.txt', Buffer.from([0xff, 0xfe, 0x00, 0x61]));
		await expect(replace({ oldText: 'a', newText: 'b' })).rejects.toThrow();
		expect(fs.readFileSync(at('a.txt'))).toEqual(Buffer.from([0xff, 0xfe, 0x00, 0x61]));
	});

	it('undoes and redoes a change, but never over a newer one', async () => {
		const history: FileHistory = { operations: [] };
		const tool = editTool(history);
		put('a.txt', 'one');
		const before = captureFiles([at('a.txt'), at('b.txt')]);
		await patch('*** Update File: a.txt', '@@', '-one', '+two', '*** Add File: b.txt', '+new');
		recordFileOperation(history, 'run', 'call', 'patch', before, captureFiles([at('a.txt'), at('b.txt')]));

		await expect(run(tool, { action: 'undo' })).resolves.toMatchObject({ toolName: 'patch', restored: [at('a.txt'), at('b.txt')] });
		expect([text('a.txt'), fs.existsSync(at('b.txt'))]).toEqual(['one', false]);
		await run(tool, { action: 'redo' });
		expect([text('a.txt'), text('b.txt')]).toEqual(['two', 'new\n']);

		put('b.txt', 'mine');
		await expect(run(tool, { action: 'undo' })).rejects.toThrow('refusing to overwrite newer changes');
		expect([text('a.txt'), text('b.txt')]).toEqual(['two', 'mine']);
		await expect(run(tool, { action: 'redo' })).rejects.toThrow('no file operation to redo');
		await expect(run(editTool(), { action: 'undo' })).rejects.toThrow('not available here');
	});
});

describe('read', () => {
	const read = (input: object = {}) => run(readTool, { path: 'a.txt', ...input });
	const numbered = (count: number, more = ''): string => Array.from({ length: count }, (_, index) => `${index + 1}${more}`).join('\n');

	it('says where to go on when a file is longer than one answer', async () => {
		put('a.txt', numbered(MAX_LINES + 5));
		await expect(read()).resolves.toBe(`${numbered(MAX_LINES)}\n\n[Showing lines 1-${MAX_LINES} of ${MAX_LINES + 5}. Use offset=${MAX_LINES + 1} to continue.]`);
		await expect(read({ offset: MAX_LINES + 1 })).resolves.toBe(numbered(MAX_LINES + 5).split('\n').slice(MAX_LINES).join('\n'));
	});

	it('reads a slice and cuts it at the size limit too', async () => {
		put('a.txt', numbered(500, 'x'.repeat(500)));
		await expect(read({ offset: 3, limit: 2 })).resolves.toBe(`3${'x'.repeat(500)}\n4${'x'.repeat(500)}`);
		const slice = (await read({ offset: 10 })) as string;
		const [, last, next] = /\[Showing lines 10-(\d+)\. Use offset=(\d+) to continue\.\]$/.exec(slice)!;
		expect(Number(next)).toBe(Number(last) + 1);
		expect(slice).toContain(`\n${last}xxx`);
		expect(slice).not.toContain(`\n${next}xxx`);
	});

	it('names a line that is too long instead of returning nothing', async () => {
		put('a.txt', `short\n${'y'.repeat(MAX_BYTES + 1)}\nlast`);
		await expect(read({ offset: 2 })).resolves.toMatch(/^\[Line 2 is larger than 50 KB/);
	});

	it('skips a line longer than one answer and finds the next one, whatever its line ends', async () => {
		for (const [first, end] of [[64 * 1024 - 1, '\r\n'], [64 * 1024, '\r\n'], [300_000, '\n'], [300_000, '\r']] as const) {
			put('a.txt', `${'y'.repeat(first)}${end}zwei Grüße${end}drei${end}`);
			await expect(read({ offset: 2, limit: 2 })).resolves.toBe('zwei Grüße\ndrei');
		}
	});

	it('refuses a line too long for the app to hold before it reads to its end', async () => {
		put('a.txt', 'one\n');
		fs.truncateSync(at('a.txt'), 600 * 1024 * 1024);
		await expect(read({ offset: 2, limit: 1 })).rejects.toThrow('byte limit');
	});

	it('reads nothing the call was not allowed to touch', async () => {
		put('a.txt', 'one');
		put('secret.txt', 'two');
		await expect(authorizedPaths.run(captureAccess([at('a.txt')]), () => readTool.run({ path: 'secret.txt' }))).rejects.toThrow('outside the approved operation');
		await expect(readTool.run({ path: 'a.txt' })).rejects.toThrow('outside the approved operation');
	});
});
