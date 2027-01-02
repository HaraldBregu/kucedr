import type { Tool } from '../types';

export const CONFIRM_TOOL_ID = 'confirm_action';

export const confirmTool: Tool = {
	id: CONFIRM_TOOL_ID,
	name: 'Confirm action',
	category: 'core',
	description:
		'Answer the approval that is waiting for the user. Call it only after you asked the user aloud and they clearly said yes or no; never to decide for them. It does nothing when no approval is waiting. Some approvals can only be settled with a button on the approval card; it then says so, and you tell the user to press it.',
	schema: {
		type: 'object',
		properties: {
			approvalId: { type: 'string', description: 'The id of the waiting approval.' },
			approve: { type: 'boolean', description: 'True only if the user said yes.' },
		},
		required: ['approvalId', 'approve'],
		additionalProperties: false,
	},
	capability: { effects: ['read'] },
	timeoutMs: 1_000,
	maxOutputBytes: 1_000,
	parseInput: (input) => input as Record<string, unknown>,
	run: () => 'Handled by the voice session.',
};
