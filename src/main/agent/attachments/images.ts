import type { AgentPromptInputCapabilities } from '../../../shared/agent_types';
import type { Message } from '../types';

/** Leaves out the images tools returned when the model does not take them: such a request would fail. Without a verified description of the model, only those of MCP tools. */
export function projectMcpImages(
	messages: readonly Message[],
	capabilities: AgentPromptInputCapabilities | null | undefined,
	verified: boolean
): Message[] {
	const taken = (mimeType: unknown): boolean =>
		capabilities?.rules.some((rule) => rule.kind === 'image' && rule.mimeTypes.includes(String(mimeType))) === true;
	return messages.map((message) => ({
		...message,
		...(message.toolCalls && {
			toolCalls: message.toolCalls.map((call) =>
				(!verified && !call.name.startsWith('mcp__')) || !call.result || typeof call.result.content === 'string'
					? call
					: {
							...call,
							result: {
								...call.result,
								content: call.result.content.map((block) =>
									block.type === 'image' && !taken(block.mimeType)
										? { type: 'text', text: '[Image left out: this model does not take it.]' }
										: block
								),
							},
						}
			),
		}),
	}));
}
