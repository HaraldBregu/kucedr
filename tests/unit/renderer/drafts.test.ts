import { appendDraftAttachments } from '../../../src/renderer/src/pages/home/attachments/append';
import { draftMoves, moveDraftAttachments } from '../../../src/renderer/src/pages/home/attachments/move';
import { movedDraft } from '../../../src/renderer/src/pages/home/attachments/moved';
import { DRAFT_STORAGE_KEY, readDraftAttachments } from '../../../src/renderer/src/pages/home/attachments/read';
import { saveDraftAttachments } from '../../../src/renderer/src/pages/home/attachments/save';
import { DRAFTS_STORAGE_KEY } from '../../../src/renderer/src/pages/home/draft/all';
import { anonymousDrafts } from '../../../src/renderer/src/pages/home/draft/anonymous';
import { forgetDraft } from '../../../src/renderer/src/pages/home/draft/forget';
import { markAnonymous } from '../../../src/renderer/src/pages/home/draft/mark';
import { moveDraft } from '../../../src/renderer/src/pages/home/draft/move';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { MAX_DRAFTS, saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { active } from '../../../src/renderer/src/spaces/active';
import { moveDrafts } from '../../../src/renderer/src/spaces/drafts';
import { forgetSpace } from '../../../src/renderer/src/spaces/forget';

const DAY = 24 * 60 * 60 * 1000;
const holdPromptFiles = jest.fn();
const file = (name: string) => ({ path: `/files/${name}`, file: { name, type: 'text/plain' } });
const names = (id: string): string[] => readDraftAttachments(id).map(({ name }) => name);
const onDisk = (): string => JSON.stringify({ ...localStorage });

beforeEach(() => {
	localStorage.clear();
	anonymousDrafts.clear();
	active.id = 'default';
	holdPromptFiles.mockReset();
	Object.defineProperty(window, 'agent', { configurable: true, value: { holdPromptFiles } });
});

afterEach(() => {
	active.id = 'default';
	jest.useRealTimers();
});

it('keeps the text of each chat apart, also between workspaces', () => {
	saveDraft('a', 'For A');
	saveDraft('b', 'For B');
	active.id = 'work';
	expect(readDraft('a')).toBe('');
	saveDraft('a', 'At work');
	expect(readDraft('a')).toBe('At work');
	expect(readDraft('a', 'default')).toBe('For A');
	saveDraft('a', '  ');
	expect(readDraft('a')).toBe('');
	expect(readDraft('a', 'default')).toBe('For A');
	expect(readDraft('b', 'default')).toBe('For B');
});

it('keeps the twenty chats last written in, for a month', () => {
	jest.useFakeTimers({ now: 100 * DAY });
	saveDraft('old', 'Forgotten');
	jest.setSystemTime(129 * DAY);
	saveDraft('recent', 'Still here');
	expect(readDraft('old')).toBe('Forgotten');
	jest.setSystemTime(131 * DAY);
	saveDraft('chat-0', 'Text 0');
	expect(readDraft('old')).toBe('');
	for (let index = 1; index < 19; index += 1) saveDraft(`chat-${index}`, `Text ${index}`);
	expect(readDraft('recent')).toBe('Still here');
	jest.setSystemTime(131 * DAY + 1);
	saveDraft('one-more', 'New');
	expect(readDraft('recent')).toBe('');
	expect(readDraft('chat-0')).toBe('Text 0');
	expect(readDraft('one-more')).toBe('New');
});

it('keeps the files of the twenty chats changed last', () => {
	for (let at = 0; at <= MAX_DRAFTS; at++) saveDraftAttachments(`chat-${at}`, [file(`${at}.txt`)]);
	expect(names('chat-0')).toEqual([]);
	expect(names('chat-1')).toEqual(['1.txt']);
	expect(names(`chat-${MAX_DRAFTS}`)).toEqual([`${MAX_DRAFTS}.txt`]);
});

it('keeps the whole of a long text, and all texts together within a million characters, the oldest going first', () => {
	jest.useFakeTimers({ now: DAY });
	const write = (id: string, length: number): void => {
		saveDraft(id, id.repeat(length));
		jest.advanceTimersByTime(1);
	};
	const kept = (): number[] => ['a', 'b', 'c'].map((id) => readDraft(id).length);
	write('a', 300_000);
	write('b', 400_000);
	expect(kept()).toEqual([300_000, 400_000, 0]);
	write('c', 500_000);
	expect(kept()).toEqual([0, 400_000, 500_000]);
	write('a', 1_200_000);
	expect(kept()).toEqual([1_000_000, 0, 0]);
});

it.each(['{broken', 'null', '[]', '{"a":null}', '{"a":{"text":7,"at":1}}'])('reads a damaged store as empty and writes to it again: %s', (value) => {
	localStorage.setItem(DRAFTS_STORAGE_KEY, value);
	localStorage.setItem(DRAFT_STORAGE_KEY, value);
	expect(readDraft('a')).toBe('');
	expect(names('a')).toEqual([]);
	saveDraft('a', 'New');
	expect(readDraft('a')).toBe('New');
});

it('moves the text and the files of a new chat to its id, in its workspace', () => {
	const since = draftMoves.length;
	active.id = 'work';
	saveDraft('new', 'Hello');
	saveDraftAttachments('new', [file('one.txt')]);
	moveDraft('new', 'real');
	moveDraftAttachments('new', 'real');
	expect([readDraft('new'), names('new')]).toEqual(['', []]);
	expect([readDraft('real'), names('real')]).toEqual(['Hello', ['one.txt']]);
	expect(holdPromptFiles).toHaveBeenLastCalledWith({ real: ['/files/one.txt'] }, {});
	expect(movedDraft('new', since)).toBe('real');
	expect(movedDraft('new', draftMoves.length)).toBe('new');
	expect(movedDraft('other', since)).toBe('other');
});

it('does not empty the chat it moves to when there is nothing to move', () => {
	saveDraft('real', 'Hello');
	saveDraftAttachments('real', [file('one.txt')]);
	moveDraft('new', 'real');
	moveDraftAttachments('new', 'real');
	expect([readDraft('real'), names('real')]).toEqual(['Hello', ['one.txt']]);
});

it('adds files to the ones a chat has already', () => {
	saveDraftAttachments('a', [file('one.txt')]);
	appendDraftAttachments('a', [{ id: 'x', kind: 'file', file: new File([], 'two.txt', { type: 'text/plain' }), path: '/files/two.txt' }]);
	expect(readDraftAttachments('a')).toEqual([
		{ path: '/files/one.txt', name: 'one.txt', mimeType: 'text/plain' },
		{ path: '/files/two.txt', name: 'two.txt', mimeType: 'text/plain' },
	]);
});

it('tells the app which files drafts still need, those of every workspace', () => {
	saveDraftAttachments('a', [file('one.txt')]);
	active.id = 'work';
	saveDraftAttachments('b', [file('two.txt')]);
	expect(holdPromptFiles).toHaveBeenLastCalledWith({ a: ['/files/one.txt'], b: ['/files/two.txt'] }, {});
	saveDraftAttachments('b', []);
	expect(holdPromptFiles).toHaveBeenLastCalledWith({ a: ['/files/one.txt'] }, {});
	forgetDraft('a', 'default');
	expect(holdPromptFiles).toHaveBeenLastCalledWith({}, {});
});

it('takes the drafts of chats kept from a deleted workspace to Personal, their files too, and no others', () => {
	saveDraft('mine', 'In Personal');
	active.id = 'work';
	for (const id of ['kept', 'gone']) {
		saveDraft(id, `For ${id}`);
		saveDraftAttachments(id, [file(`${id}.txt`)]);
	}
	active.id = 'default';
	moveDrafts(['kept'], 'work', 'default');
	forgetSpace('work');
	expect(['mine', 'kept', 'gone'].map((id) => readDraft(id))).toEqual(['In Personal', 'For kept', '']);
	expect(names('kept')).toEqual(['kept.txt']);
	expect(onDisk()).not.toMatch(/@work|For gone|gone\.txt/);
	expect(holdPromptFiles).toHaveBeenLastCalledWith({ kept: ['/files/kept.txt'] }, {});
});

it.each(['{broken', 'null', '[]'])('deletes a workspace whose stored drafts are damaged: %s', (value) => {
	saveDraft('mine', 'In Personal');
	for (const key of [DRAFTS_STORAGE_KEY, DRAFT_STORAGE_KEY]) localStorage.setItem(`${key}@work`, value);
	moveDrafts(['kept'], 'work', 'default');
	forgetSpace('work');
	expect(readDraft('mine')).toBe('In Personal');
	expect(onDisk()).not.toContain('@work');
});

it('forgets only the chat that is deleted', () => {
	for (const id of ['a', 'b']) {
		saveDraft(id, `For ${id}`);
		saveDraftAttachments(id, [file(`${id}.txt`)]);
	}
	forgetDraft('a');
	expect([readDraft('a'), names('a')]).toEqual(['', []]);
	expect([readDraft('b'), names('b')]).toEqual(['For b', ['b.txt']]);
});

describe('an anonymous chat', () => {
	it('leaves nothing of what is written or added on disk', () => {
		markAnonymous('secret', true);
		saveDraft('secret', 'My illness');
		saveDraftAttachments('secret', [file('blood-test.txt')]);
		expect([readDraft('secret'), names('secret')]).toEqual(['My illness', ['blood-test.txt']]);
		expect(onDisk()).not.toMatch(/illness|blood-test|secret/);
		expect(holdPromptFiles).toHaveBeenLastCalledWith({}, { secret: ['/files/blood-test.txt'] });
	});

	it('takes what was written before off the disk, and puts it back when it is no longer anonymous', () => {
		saveDraft('secret', 'My illness');
		saveDraftAttachments('secret', [file('blood-test.txt')]);
		markAnonymous('secret', true);
		expect(onDisk()).not.toMatch(/illness|blood-test/);
		expect([readDraft('secret'), names('secret')]).toEqual(['My illness', ['blood-test.txt']]);
		markAnonymous('secret', true);
		expect(readDraft('secret')).toBe('My illness');
		markAnonymous('secret', false);
		expect(onDisk()).toMatch(/illness/);
		expect([readDraft('secret'), names('secret')]).toEqual(['My illness', ['blood-test.txt']]);
	});

	it('is gone once it is deleted', () => {
		markAnonymous('secret', true);
		saveDraft('secret', 'My illness');
		forgetDraft('secret');
		expect(readDraft('secret')).toBe('');
		expect(anonymousDrafts.size).toBe(0);
	});
});
