import { codingRows } from '../../../src/renderer/src/pages/home/components/pairs';
import type { CodingActivitySession } from '../../../src/shared/coding_types';

const session = (id: string, extra: Partial<CodingActivitySession> = {}): CodingActivitySession => ({
	id,
	chatId: 'chat',
	workspaceId: 'default',
	harness: 'claude',
	folder: '/repo',
	task: 'Review the diff',
	status: 'running',
	startedAt: '2026-12-10T10:00:00.000Z',
	review: true,
	changedFiles: [],
	...extra,
});

const ids = (rows: ReturnType<typeof codingRows>) =>
	rows.map((row) => ('id' in row ? row.id : row.map((item) => item.id)));

it('pairs two read-only sessions on the same chat and task started within 60 s, in order', () => {
	const rows = codingRows([
		session('a'),
		session('other', { review: false, task: 'Fix it' }),
		session('b', { startedAt: '2026-12-10T10:01:00.000Z', harness: 'codex' }),
	]);
	expect(ids(rows)).toEqual([['a', 'b'], 'other']);
});

it.each([
	['a different task', { task: 'Something else' }],
	['a different chat', { chatId: 'other-chat' }],
	['a start more than 60 s apart', { startedAt: '2026-12-10T10:01:00.001Z' }],
	['a writing session', { review: false }],
])('does not pair across %s', (_label, extra) => {
	expect(ids(codingRows([session('a'), session('b', extra)]))).toEqual(['a', 'b']);
});

it('leaves a third matching session on its own', () => {
	expect(ids(codingRows([session('a'), session('b'), session('c')]))).toEqual([['a', 'b'], 'c']);
});
