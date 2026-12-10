import type { JournalEntry } from '../../../../src/main/agent/tools/plan/entry';
import { verdict } from '../../../../src/main/agent/tools/plan/verdict';
import { refusal } from '../../../../src/main/agent/tools/plan/refusal';

const at = '2026-12-10T10:00:00.000Z';
const none = { costMicros: 0, unknownCalls: 0 };
const created: JournalEntry = { at, type: 'plan_created', reason: 'planned' };
const revised: JournalEntry = { at, type: 'plan_revised', reason: 'again' };
const propose = (step: number, irreversible = false): JournalEntry => ({
	at,
	type: 'step_proposed',
	step,
	irreversible,
	reason: 'proposed',
});
const record = (type: JournalEntry['type'], step: number): JournalEntry => ({ at, type, step, reason: 'r' });

it('continues a fresh plan', () => {
	expect(verdict([created, propose(1)], none)).toEqual({ verdict: 'continue' });
});

it('stops when the same step fails twice, but not after a revision', () => {
	const failed = [created, propose(1), record('step_failed', 1), record('step_failed', 1)];
	expect(verdict(failed, none).verdict).toBe('stop');
	expect(verdict([created, propose(1), record('step_failed', 1), record('step_failed', 2)], none).verdict).toBe(
		'continue'
	);
	expect(verdict([...failed, revised, propose(1)], none).verdict).toBe('continue');
});

it('stops after more than three revisions without a done step', () => {
	const three = [created, revised, revised, revised];
	expect(verdict(three, none).verdict).toBe('continue');
	expect(verdict([...three, revised], none).verdict).toBe('stop');
	expect(verdict([created, revised, revised, record('step_done', 1), revised, revised], none).verdict).toBe(
		'continue'
	);
});

it('stops over the spend limit and counts unknown cost calls, never as zero', () => {
	expect(verdict([created], { costMicros: 5_000_001, unknownCalls: 0 }).verdict).toBe('stop');
	expect(verdict([created], { costMicros: 0, unknownCalls: 51 }).verdict).toBe('stop');
	expect(verdict([created], { costMicros: 5_000_000, unknownCalls: 50 }).verdict).toBe('continue');
});

it('stops a plan the user stopped', () => {
	expect(verdict([created, { at, type: 'stopped', reason: 'user' }], none).verdict).toBe('stop');
});

it('refuses to mark an irreversible step done before its approval is recorded', () => {
	const plan = [created, propose(1, true), propose(2)];
	expect(refusal(plan, 1, 'done')).toBeDefined();
	expect(refusal(plan, 1, 'approved')).toBeUndefined();
	expect(refusal([...plan, record('step_approved', 1)], 1, 'done')).toBeUndefined();
	expect(refusal(plan, 2, 'done')).toBeUndefined();
	expect(refusal(plan, 3, 'failed')).toBeDefined();
	expect(refusal([created, propose(1, true), record('step_approved', 1), revised, propose(1, true)], 1, 'done')).toBeDefined();
});
