import { randomUUID } from 'node:crypto';
import { forgetDraft } from '../../../src/renderer/src/pages/home/draft/forget';
import { giveDraft } from '../../../src/renderer/src/pages/home/draft/give';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { moveDrafts } from '../../../src/renderer/src/spaces/drafts';
import { forgetSpace } from '../../../src/renderer/src/spaces/forget';

let chat: string;
let work: string;

beforeEach(() => {
	Object.defineProperty(window, 'agent', { configurable: true, value: { holdPromptFiles: jest.fn() } });
	localStorage.clear();
	chat = randomUUID();
	work = randomUUID();
});

describe('a dictated text that comes after its chat was left', () => {
	it('is kept as the unsent message of the chat, behind what was written there', () => {
		saveDraft(chat, 'Buy', work);
		giveDraft(chat, 'milk', work, '');
		expect(readDraft(chat, work)).toMatch(/^Buy\s+milk$/);
	});

	it('is not kept for a chat that was deleted meanwhile', () => {
		saveDraft(chat, 'Buy', work);
		forgetDraft(chat, work);
		giveDraft(chat, 'milk', work, '');
		expect(readDraft(chat, work)).toBe('');
		expect(JSON.stringify({ ...localStorage })).not.toContain('milk');
	});

	it('is not kept for a workspace that was deleted meanwhile', () => {
		forgetSpace(work);
		giveDraft(chat, 'milk', work, '');
		expect(JSON.stringify({ ...localStorage })).not.toContain('milk');
	});

	it('goes to the workspace the chat was moved to, also when it is moved back', () => {
		moveDrafts([chat], work, 'default');
		giveDraft(chat, 'milk', work, '');
		expect([readDraft(chat, 'default'), readDraft(chat, work)]).toEqual(['milk', '']);
		moveDrafts([chat], 'default', work);
		giveDraft(chat, 'bread', 'default', '');
		expect([readDraft(chat, 'default'), readDraft(chat, work)]).toEqual(['', expect.stringMatching(/^milk\s+bread$/)]);
	});

	it('is not kept when the workspace the chat was moved to is deleted', () => {
		const other = randomUUID();
		moveDrafts([chat], work, other);
		forgetSpace(other);
		giveDraft(chat, 'milk', work, '');
		expect(JSON.stringify({ ...localStorage })).not.toContain('milk');
	});
});
