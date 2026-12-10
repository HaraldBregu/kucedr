import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { writeAuthorizedFile } from '../../files/write';
import { authorizeFilePath } from '../../files/authorize';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';
import { planIdSchema, planSchema } from './schema';
import { planKey } from './id';
import { renderPlan } from './render';
import { journalFile } from './file';
import { openJournal } from './open';
import { recordJournal } from './record';
import { proposal } from './proposal';
import { refusal } from './refusal';
import type { JournalEntry } from './entry';

export const planTool = tool({
	id: 'plan',
	category: 'core',
	name: 'Plan',
	description:
		"action plan records a plan for a goal as ordered steps and shows it to the user. Each step has an owner (self, a skill, a task, a coding agent or a subagent), a done-when check, a cost class (low, medium, high or unknown, never a number), the permissions it would need and whether it can be undone. Add the assumptions and the open questions. It runs nothing and starts nothing: after planning, stop and ask the user before any step runs. Every plan keeps a journal of decisions; the result gives the planId. To revise a plan pass its planId and the reason. Set save to true only when the user asks to keep the plan; it is then written to plans/<planId>.md in the workspace folder, with its journal next to it. action step records in the plan's journal what happened to step number step of plan planId: approved (the user agreed to run it; the user is asked to confirm), declined, done or failed, with the reason. It records only and runs nothing: run an approved step yourself through the normal tools, then record how it went. A step that cannot be undone is marked done only after its approval is recorded. When a result says stop, do not plan or run anything more for this goal and tell the user the reason.",
	inputSchema: z.object({
		action: z.enum(['plan', 'step']),
		plan: planSchema.optional().describe('plan: the plan.'),
		planId: planIdSchema.optional().describe('The plan id from an earlier result. Required for step and to revise.'),
		reason: z
			.string()
			.trim()
			.min(1)
			.optional()
			.describe('plan: why the plan is made or revised. step: why, in one line: what the user said, or what the check showed.'),
		save: z.boolean().optional().describe('plan: true only when the user asked to keep the plan as a file.'),
		step: z.number().int().min(1).optional().describe('step: the step number in the current plan.'),
		status: z.enum(['approved', 'declined', 'done', 'failed']).optional().describe('step: what happened.'),
	}),
	access: ({ action, plan, planId, save }) => {
		const workspace = currentWorkspace();
		const id = action === 'step' ? planId : plan ? planKey(plan.goal, planId) : undefined;
		if (!id) return {};
		if (action === 'plan' && save)
			return {
				write: [
					resolveUserPath(`plans/${id}.md`, workspace.files),
					resolveUserPath(`plans/${id}.jsonl`, workspace.files),
				],
			};
		const { file, local } = journalFile(workspace, id);
		return file === local ? {} : { write: [file] };
	},
	execute: async ({ action, plan, planId, reason, save, step, status }, signal) => {
		const workspace = currentWorkspace();
		const sessionId = executionScope.getStore()?.sessionId;
		const at = new Date().toISOString();
		if (action === 'step') {
			if (!planId || !step || !status || !reason) throw new Error('step needs planId, step, status and reason.');
			const existing = await openJournal(workspace, planId);
			if (existing.length === 0) throw new Error('No plan has this id.');
			const refused = refusal(existing, step, status);
			if (refused) return { planId, recorded: false, verdict: 'stop', reason: refused };
			const proposed = proposal(existing, step);
			const outcome = await recordJournal(workspace, planId, existing, [
				{ at, type: `step_${status}`, step, title: proposed?.title, costClass: proposed?.costClass, reason, sessionId },
			]);
			return { planId, recorded: true, ...outcome };
		}
		if (!plan) throw new Error('plan needs plan.');
		const id = planKey(plan.goal, planId);
		const existing = await openJournal(workspace, id);
		if (planId && existing.length === 0) throw new Error('No plan has this id.');
		const markdown = renderPlan(plan);
		const resolved = save ? authorizeFilePath(`plans/${id}.md`) : undefined;
		if (resolved) await writeAuthorizedFile(resolved, markdown, signal);
		const revised = existing.length > 0;
		const entries: JournalEntry[] = [
			{
				at,
				type: revised ? 'plan_revised' : 'plan_created',
				goal: plan.goal,
				reason: reason ?? (revised ? 'The plan was revised.' : 'The goal was planned.'),
				sessionId,
			},
			...plan.steps.map(
				(planStep, index): JournalEntry => ({
					at,
					type: 'step_proposed',
					step: index + 1,
					title: planStep.title,
					costClass: planStep.costClass,
					irreversible: planStep.irreversible,
					reason: `Done when: ${planStep.doneWhen}`,
					sessionId,
				})
			),
		];
		const outcome = await recordJournal(workspace, id, existing, entries);
		return { markdown, planId: id, ...(resolved ? { path: resolved } : {}), ...outcome };
	},
});
