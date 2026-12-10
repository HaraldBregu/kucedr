import { z } from 'zod';

export const OWNER_KINDS = ['self', 'skill', 'task', 'coding_agent', 'subagent'] as const;
export const COST_CLASSES = ['low', 'medium', 'high', 'unknown'] as const;
export const PERMISSION_SCOPES = [
	'read',
	'write',
	'execute',
	'external',
	'sensor',
	'paid',
	'persistence',
] as const;

const ownerSchema = z
	.object({
		kind: z.enum(OWNER_KINDS).describe('Who carries out the step.'),
		name: z
			.string()
			.trim()
			.min(1)
			.optional()
			.describe('The skill name, task name, coding agent or subagent role. Required for a skill.'),
	})
	.strict()
	.refine((owner) => owner.kind !== 'skill' || Boolean(owner.name), {
		message: 'A skill owner needs the skill name.',
	});

const stepSchema = z
	.object({
		title: z.string().trim().min(1).describe('What the step does, in one line.'),
		owner: ownerSchema,
		doneWhen: z
			.string()
			.trim()
			.min(1)
			.describe('A check anyone can run to tell the step is finished.'),
		costClass: z
			.enum(COST_CLASSES)
			.describe(
				'low, medium or high from known price data only. Use unknown when no price is known. Never state a number.'
			),
		needsPermission: z
			.array(z.enum(PERMISSION_SCOPES))
			.describe('The kinds of permission the step would ask for. Empty when it needs none.'),
		irreversible: z
			.boolean()
			.describe('True when the step cannot be undone. It then needs the user\'s recorded approval before it is marked done.'),
	})
	.strict();

export const planSchema = z
	.object({
		goal: z.string().trim().min(1).describe('The outcome the user wants, as a testable statement.'),
		steps: z.array(stepSchema).min(1).max(20).describe('The ordered steps.'),
		assumptions: z.array(z.string().trim().min(1)).describe('What the plan takes as given.'),
		openQuestions: z
			.array(z.string().trim().min(1))
			.describe('What the user must answer before any step runs.'),
	})
	.strict();

export type Plan = z.infer<typeof planSchema>;

export const planIdSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/)
	.describe('The plan id from an earlier plan result.');
