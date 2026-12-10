import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';
import { planIdSchema } from './schema';
import { journalFile } from './file';
import { openJournal } from './open';
import { proposal } from './proposal';
import { refusal } from './refusal';
import { recordJournal } from './record';

export const planStepTool = tool({
	id: 'plan_step',
	category: 'core',
	name: 'Plan step',
	description:
		"Record in a plan's journal what happened to one of its steps: approved (the user agreed to run it; the user is asked to confirm), declined, done or failed, with the reason. It records only and runs nothing: run an approved step yourself through the normal tools, then record how it went. A step that cannot be undone is marked done only after its approval is recorded. When the result says stop, stop working on the plan and tell the user the reason.",
	inputSchema: z.object({
		planId: planIdSchema,
		step: z.number().int().min(1).describe('The step number in the current plan.'),
		status: z.enum(['approved', 'declined', 'done', 'failed']),
		reason: z.string().trim().min(1).describe('Why, in one line: what the user said, or what the check showed.'),
	}),
	access: ({ planId }) => {
		const { file, local } = journalFile(currentWorkspace(), planId);
		return file === local ? {} : { write: [file] };
	},
	execute: async ({ planId, step, status, reason }) => {
		const workspace = currentWorkspace();
		const existing = await openJournal(workspace, planId);
		if (existing.length === 0) throw new Error('No plan has this id.');
		const refused = refusal(existing, step, status);
		if (refused) return { planId, recorded: false, verdict: 'stop', reason: refused };
		const proposed = proposal(existing, step);
		const outcome = await recordJournal(workspace, planId, existing, [
			{
				at: new Date().toISOString(),
				type: `step_${status}`,
				step,
				title: proposed?.title,
				costClass: proposed?.costClass,
				reason,
				sessionId: executionScope.getStore()?.sessionId,
			},
		]);
		return { planId, recorded: true, ...outcome };
	},
});
