import type { Message, Tool } from '../types';
import { isInternalMessage } from './run_internal';
import { isSkillMessage } from './run_skill_message';
import { discoveredToolIds } from './run_discovered';
import { expandRunContext } from '../session/session_expand_run_context';
import { turnStart } from './run_turn_start';

export const CONTEXT_BYTES_PER_TOKEN = 3;
export const MAX_CONTEXT_TOOL_RESULT_TOKENS = 2_048;

export interface ModelContextBudgetInput {
	systemPrompt?: string;
	protectedSystemPrompt?: string;
	contextMessages?: Message[];
	messages: Message[];
	tools: Tool[];
	maxInputTokens: number;
	maxTurnInputTokens?: number;
	contextWindow?: number;
}

export interface ModelContextBudgetResult {
	systemPrompt?: string;
	messages: Message[];
	tools: Tool[];
	estimatedTokens: number;
}

function contextBytes(value: unknown): number {
	return Buffer.byteLength(
		JSON.stringify(value, function (key, current: unknown) {
			if (
				key === 'base64' &&
				typeof current === 'string' &&
				this &&
				typeof this === 'object' &&
				['image', 'document', 'file'].includes(String((this as Record<string, unknown>).type))
			) {
				return `[binary attachment: ${Math.floor((current.length * 3) / 4)} bytes]`;
			}
			return current;
		}),
		'utf8'
	);
}

export function fitModelContext(input: ModelContextBudgetInput): ModelContextBudgetResult {
	let maxInputTokens = Math.max(256, Math.floor(input.maxInputTokens));
	const maxTurnInputTokens = Math.max(maxInputTokens, Math.floor(input.maxTurnInputTokens ?? 0));
	const referenced = new Set(
		discoveredToolIds([...(input.contextMessages ?? []), ...input.messages])
	);
	const toolView = input.tools
		.filter((tool) => !tool.deferred || referenced.has(tool.id))
		.map((tool) => ({
			name: tool.id,
			description: tool.description,
			schema: tool.schema,
		}));
	const combinedSystemPrompt = [input.systemPrompt, input.protectedSystemPrompt]
		.filter(Boolean)
		.join('\n\n');
	const contextMessages = input.contextMessages ?? [];
	const fullTokens =
		Math.ceil(
			contextBytes({
				systemPrompt: combinedSystemPrompt,
				messages: [...contextMessages, ...input.messages],
				tools: toolView,
			}) / CONTEXT_BYTES_PER_TOKEN
		) + 32;
	if (fullTokens <= maxInputTokens) {
		return {
			systemPrompt: combinedSystemPrompt || undefined,
			messages: [...contextMessages, ...input.messages],
			tools: input.tools,
			estimatedTokens: fullTokens,
		};
	}

	const requiredContextMessages = input.messages.filter(isSkillMessage);
	const messages = structuredClone(input.messages.filter((message) => !isSkillMessage(message)));
	const summary = messages[0]?.role === 'summary' ? messages.shift() : undefined;
	let latestUserIndex = -1;
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		if (messages[index].role !== 'user' || isInternalMessage(messages[index])) continue;
		latestUserIndex = turnStart(messages, index);
		break;
	}
	if (latestUserIndex < 0) latestUserIndex = Math.max(0, messages.length - 1);
	for (const [index, message] of messages.entries()) {
		if (message.role !== 'assistant') continue;
		if (
			index > latestUserIndex &&
			Math.ceil(
				contextBytes({
					systemPrompt: combinedSystemPrompt,
					messages: [...requiredContextMessages, ...messages.slice(latestUserIndex)],
					tools: toolView,
				}) / CONTEXT_BYTES_PER_TOKEN
			) +
				32 <=
				maxInputTokens
		)
			break;
		if (Array.isArray(message.content)) {
			message.content = message.content.map((block) => {
				if (block.type !== 'provider_item') return block;
				const bytes = Buffer.byteLength(JSON.stringify(block), 'utf8');
				return bytes / CONTEXT_BYTES_PER_TOKEN > MAX_CONTEXT_TOOL_RESULT_TOKENS
					? { type: 'text', text: `[provider state omitted: ${bytes} bytes]` }
					: block;
			});
		}
		message.toolCalls = message.toolCalls?.map((call) => {
			const argsBytes = Buffer.byteLength(JSON.stringify(call.args), 'utf8');
			const resultBytes = call.result
				? contextBytes(call.result.content)
				: 0;
			return {
				...call,
				...(argsBytes / CONTEXT_BYTES_PER_TOKEN > MAX_CONTEXT_TOOL_RESULT_TOKENS
					? { args: { omitted: `[tool arguments omitted: ${argsBytes} bytes]` } }
					: {}),
				...(call.result && resultBytes / CONTEXT_BYTES_PER_TOKEN > MAX_CONTEXT_TOOL_RESULT_TOKENS
					? {
							result: {
								...call.result,
								content: `[tool result omitted: ${resultBytes} bytes]`,
							},
						}
					: {}),
			};
		});
	}

	let selectedMessages = expandRunContext(
		messages.slice(0, latestUserIndex),
		messages.slice(latestUserIndex)
	);

	const minimumSystem = (input.systemPrompt ?? '').slice(0, 1_536);
	let systemPrompt = input.systemPrompt ?? '';
	const protectedSystemPrompt = input.protectedSystemPrompt ?? '';
	let mandatoryTokens =
		Math.ceil(
			contextBytes({
				systemPrompt: [minimumSystem, protectedSystemPrompt].filter(Boolean).join('\n\n'),
				messages: [...requiredContextMessages, ...selectedMessages],
				tools: toolView,
			}) / CONTEXT_BYTES_PER_TOKEN
		) + 32;
	if (mandatoryTokens > maxTurnInputTokens) {
		const parts = [
			...(protectedSystemPrompt ? ['The mode instructions'] : []),
			...(requiredContextMessages.length > 0 ? ['the loaded skill instructions'] : []),
			'the workspace context, current user turn, and available tool schemas',
		].join(', ');
		throw new Error(
			`${parts.charAt(0).toUpperCase()}${parts.slice(1)} ${
				input.contextWindow
					? `need about ${mandatoryTokens} tokens, but this model's context of ${input.contextWindow} tokens leaves ${maxTurnInputTokens} for input. Load the model with a larger context if it runs on this machine, or choose a model with a larger one.`
					: 'exceed the model context budget.'
			}`
		);
	}

	mandatoryTokens =
		Math.ceil(
			contextBytes({
				systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n'),
				messages: [...requiredContextMessages, ...selectedMessages],
				tools: toolView,
			}) / CONTEXT_BYTES_PER_TOKEN
		) + 32;
	if (mandatoryTokens > maxInputTokens) maxInputTokens = Math.min(mandatoryTokens, maxTurnInputTokens);
	if (mandatoryTokens > maxInputTokens) {
		const marker ='\n\n[Additional system context omitted to fit the model context budget.]';
		const excessCharacters = (mandatoryTokens - maxInputTokens) * CONTEXT_BYTES_PER_TOKEN;
		systemPrompt = `${systemPrompt.slice(0, Math.max(minimumSystem.length, systemPrompt.length - excessCharacters - marker.length))}${marker}`;
		while (
			Math.ceil(
				contextBytes({
					systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n'),
					messages: [...requiredContextMessages, ...selectedMessages],
					tools: toolView,
				}) / CONTEXT_BYTES_PER_TOKEN
			) +
				32 >
			maxInputTokens
		) {
			if (systemPrompt.length <= minimumSystem.length + marker.length) {
				systemPrompt = minimumSystem;
				break;
			}
			systemPrompt = `${systemPrompt.slice(0, -Math.min(512, systemPrompt.length - minimumSystem.length - marker.length) - marker.length)}${marker}`;
		}
	}

	const selectedTools = input.tools;
	const optionalContextMessages = summary ? [summary, ...contextMessages] : [...contextMessages];
	while (optionalContextMessages.length > 0) {
		const candidateTokens =
			Math.ceil(
				contextBytes({
					systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n'),
					messages: [...requiredContextMessages, ...optionalContextMessages, ...selectedMessages],
					tools: toolView,
				}) / CONTEXT_BYTES_PER_TOKEN
			) + 32;
		if (candidateTokens <= maxInputTokens) break;
		optionalContextMessages.pop();
	}

	let cursor = latestUserIndex;
	let omittedPrior = false;
	while (cursor > 0) {
		let previousUserIndex = cursor - 1;
		while (
			previousUserIndex > 0 &&
			(messages[previousUserIndex].role !== 'user' || isInternalMessage(messages[previousUserIndex]))
		) {
			previousUserIndex -= 1;
		}
		previousUserIndex = turnStart(messages, previousUserIndex);
		const candidateMessages = expandRunContext(
			messages.slice(0, previousUserIndex),
			messages.slice(previousUserIndex)
		);
		const candidateTokens =
			Math.ceil(
				contextBytes({
					systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n'),
					messages: [...requiredContextMessages, ...optionalContextMessages, ...candidateMessages],
					tools: toolView,
				}) / CONTEXT_BYTES_PER_TOKEN
			) + 32;
		if (candidateTokens > maxInputTokens) {
			omittedPrior = true;
			break;
		}
		selectedMessages = candidateMessages;
		cursor = previousUserIndex;
	}

	if (omittedPrior) {
		const marker: Message = {
			role: 'user',
			content: '[Earlier conversation omitted to fit the model context budget.]',
		};
		const candidateMessages = [marker, ...selectedMessages];
		const markerTokens =
			Math.ceil(
				contextBytes({
					systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n'),
					messages: [...requiredContextMessages, ...optionalContextMessages, ...candidateMessages],
					tools: toolView,
				}) / CONTEXT_BYTES_PER_TOKEN
			) + 32;
		if (markerTokens <= maxInputTokens) selectedMessages = candidateMessages;
	}

	const estimatedTokens =
		Math.ceil(
			contextBytes({
				systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n'),
				messages: [...requiredContextMessages, ...optionalContextMessages, ...selectedMessages],
				tools: toolView,
			}) / CONTEXT_BYTES_PER_TOKEN
		) + 32;
	return {
		systemPrompt: [systemPrompt, protectedSystemPrompt].filter(Boolean).join('\n\n') || undefined,
		messages: [...requiredContextMessages, ...optionalContextMessages, ...selectedMessages],
		tools: selectedTools,
		estimatedTokens,
	};
}
