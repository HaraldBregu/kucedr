import { planSchema } from '../../../../src/main/agent/tools/plan/schema';
import { planPath } from '../../../../src/main/agent/tools/plan/path';

const step = {
	title: 'Draft the report',
	owner: { kind: 'skill', name: 'docx' },
	doneWhen: 'The file opens and has the three sections.',
	costClass: 'unknown',
	needsPermission: ['write'],
	irreversible: false,
};
const plan = { goal: 'Ship the report', steps: [step], assumptions: [], openQuestions: [] };

it('accepts a complete plan', () => {
	expect(planSchema.safeParse(plan).success).toBe(true);
});

it('rejects a skill owner without a name, a numeric cost and an empty step list', () => {
	expect(planSchema.safeParse({ ...plan, steps: [{ ...step, owner: { kind: 'skill' } }] }).success).toBe(false);
	expect(planSchema.safeParse({ ...plan, steps: [{ ...step, costClass: 12 }] }).success).toBe(false);
	expect(planSchema.safeParse({ ...plan, steps: [{ ...step, cost: 12 }] }).success).toBe(false);
	expect(planSchema.safeParse({ ...plan, steps: [] }).success).toBe(false);
});

it('names the file by date and slug', () => {
	expect(planPath('Ship the Report!', new Date(2026, 11, 9))).toBe('plans/2026-12-09-ship-the-report.md');
	expect(planPath('???', new Date(2026, 11, 9))).toBe('plans/2026-12-09-plan.md');
});
