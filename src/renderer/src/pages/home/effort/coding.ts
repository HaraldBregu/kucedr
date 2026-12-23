import { CODING_THINKING_LEVELS, type CodingThinkingLevel } from '@shared/coding_types';

type Level = Exclude<CodingThinkingLevel, 'off'>;

// The efforts a coding agent offers for a model, which is empty for the agent's own default.
export function codingLevels(
	agent: string | undefined,
	models: readonly { readonly id: string; readonly thinkingLevels?: readonly CodingThinkingLevel[] }[] | undefined,
	modelId: string | undefined
): Level[] {
	// OpenCode takes an effort only along with a model.
	if (agent === 'opencode' && !modelId) return [];
	return (models?.find((model) => model.id === modelId)?.thinkingLevels ?? CODING_THINKING_LEVELS).filter((level): level is Level => level !== 'off');
}
