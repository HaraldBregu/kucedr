import { z } from 'zod';
import { currentWorkspace } from '../../../workspaces/current';
import { resolveUserPath } from '../../../shared/user_path';
import { writeAuthorizedFile } from '../../files/write';
import { authorizeFilePath } from '../../files/authorize';
import { tool } from '../tool';
import { planSchema } from './schema';
import { planPath } from './path';
import { renderPlan } from './render';

export const planTool = tool({
	id: 'plan',
	category: 'core',
	name: 'Plan',
	description:
		'Record a plan for a goal as ordered steps and show it to the user. Each step has an owner (self, a skill, a task, a coding agent or a subagent), a done-when check, a cost class (low, medium, high or unknown, never a number) and the permissions it would need. Add the assumptions and the open questions. It runs nothing and starts nothing: after planning, stop and ask the user before any step runs. Set save to true only when the user asks to keep the plan; it is then written to plans/<date>-<slug>.md in the workspace folder.',
	inputSchema: z.object({
		plan: planSchema,
		save: z.boolean().optional().describe('True only when the user asked to keep the plan as a file.'),
	}),
	access: ({ plan, save }) =>
		save ? { write: [resolveUserPath(planPath(plan.goal), currentWorkspace().files)] } : {},
	execute: async ({ plan, save }, signal) => {
		const markdown = renderPlan(plan);
		if (!save) return { markdown };
		const resolved = authorizeFilePath(planPath(plan.goal));
		await writeAuthorizedFile(resolved, markdown, signal);
		return { markdown, path: resolved };
	},
});
