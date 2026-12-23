import type { BotInput } from '../../shared/bot';
import { terminalPrograms } from '../../shared/terminal';

// A task keeps what it picked only while the bot runs on that kind: a model, a coding agent or a terminal program.
export function fitTasks(input: BotInput): BotInput {
	const { harness } = input;
	return {
		...input,
		tasks: input.tasks?.map(({ harness: agent, model, effort, ...task }) => ({
			...task,
			...(harness && agent && (!harness.terminal || terminalPrograms.some((program) => program === agent.id)) ? { harness: agent } : {}),
			...(!harness && model ? { model, ...(effort ? { effort } : {}) } : {}),
		})),
	};
}
