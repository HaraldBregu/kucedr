import type { BotInput } from '../../shared/bot';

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
