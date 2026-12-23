import type { BotInput } from '../../shared/bot';

// A task keeps what it picked only while the bot runs on that kind: a model or a coding agent.
export function fitTasks(input: BotInput): BotInput {
	return {
		...input,
		tasks: input.tasks?.map(({ harness, model, effort, ...task }) => ({
			...task,
			...(input.harness && harness ? { harness } : {}),
			...(!input.harness && model ? { model, ...(effort ? { effort } : {}) } : {}),
		})),
	};
}
