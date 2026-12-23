import type { Bot, BotChange, BotInput } from '../../shared/bot';
import { botSkills } from '../../shared/bot_skills';
import { mergeTasks } from '../../shared/bot_tasks';
import { botTools } from '../../shared/bot_tools';

export function mergeBot({ toolsOff, ...bot }: Bot, input: BotInput, { fields, tasks = [] }: BotChange): BotInput {
	return {
		...bot,
		tools: botTools({ ...bot, toolsOff }),
		skills: botSkills({ ...bot, toolsOff }),
		...Object.fromEntries(fields.map((field) => [field, input[field]])),
		tasks: mergeTasks(bot.tasks ?? [], input.tasks ?? [], tasks),
	};
}
