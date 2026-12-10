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
import type { JournalEntry } from './entry';

export const planTool = tool({
	id: 'plan',
	category: 'core',
	name: 'Plan',
	description:
		'Record a plan for a goal as ordered steps and show it to the user. Each step has an owner (self, a skill, a task, a coding agent or a subagent), a done-when check, a cost class (low, medium, high or unknown, never a number), the permissions it would need and whether it can be undone. Add the assumptions and the open questions. It runs nothing and starts nothing: after planning, stop and ask the user before any step runs. Every plan keeps a journal of decisions; the result gives the planId. To revise a plan pass its planId and the reason. When the result says stop, do not plan or run anything more for this goal and tell the user the reason. Set save to true only when the user asks to keep the plan; it is then written to plans/<planId>.md in the workspace folder, with its journal next to it.',
	inputSchema: z.object({
		plan: planSchema,
		planId: planIdSchema.optional(),
		reason: z.string().trim().min(1).optional().describe('Why the plan is made or revised.'),
		save: z.boolean().optional().describe('True only when the user asked to keep the plan as a file.'),
	}),
	access: ({ plan, planId, save }) => {
		const workspace = currentWorkspace();
		const id = planKey(plan.goal, planId);
		if (save)
			return {
				write: [
					resolveUserPath(`plans/${id}.md`, workspace.files),
					resolveUserPath(`plans/${id}.jsonl`, workspace.files),
				],
			};
		const { file, local } = journalFile(workspace, id);
		return file === local ? {} : { write: [file] };
	},
	execute: async ({ plan, planId, reason, save }, signal) => {
		const workspace = currentWorkspace();
		const id = planKey(plan.goal, planId);
		const existing = await openJournal(workspace, id);
		if (planId && existing.length === 0) throw new Error('No plan has this id.');
		const markdown = renderPlan(plan);
		const resolved = save ? authorizeFilePath(`plans/${id}.md`) : undefined;
		if (resolved) await writeAuthorizedFile(resolved, markdown, signal);
		const at = new Date().toISOString();
		const sessionId = executionScope.getStore()?.sessionId;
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
				(step, index): JournalEntry => ({
					at,
					type: 'step_proposed',
					step: index + 1,
					title: step.title,
					costClass: step.costClass,
					irreversible: step.irreversible,
					reason: `Done when: ${step.doneWhen}`,
					sessionId,
				})
			),
		];
		const outcome = await recordJournal(workspace, id, existing, entries);
		return { markdown, planId: id, ...(resolved ? { path: resolved } : {}), ...outcome };
	},
});
