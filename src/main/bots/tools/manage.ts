import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { MODEL_REASONING_EFFORTS } from '../../../shared/agent_types';
import {
	BOT_DESCRIPTION_MAX,
	BOT_DETAIL_MAX,
	BOT_IMAGE,
	BOT_NAME_MAX,
	BOT_PICTURE,
	BOT_PICTURE_MAX,
	BOT_TASK_MAX,
} from '../../../shared/bot';
import { withNeeds } from '../../../shared/bot_needs';
import { botSkills } from '../../../shared/bot_skills';
import { BOT_SPLITS } from '../../../shared/bot_splits';
import { BOT_ALWAYS_TOOLS, BOT_TOOL_IDS, botTools } from '../../../shared/bot_tools';
import { botIds } from '../../../shared/bot_ids';
import { CODING_THINKING_LEVELS } from '../../../shared/coding_types';
import { AgentChannels } from '../../../shared/ipc_channels_definitions';
import { checkBot } from '../check';
import { createBot } from '../create';
import { listenBots } from '../listen';
import { removeBot } from '../remove';
import { nameTaken } from '../taken';
import { updateBot } from '../update';
import { workspaceBots } from '../workspace';
import { resourceRoot } from '../../shared/resource_root';
import { currentWorkspace } from '../../workspaces/current';
import { sendToWorkspace } from '../../workspaces/send';
import { createSkillRegistrySnapshot } from '../../agent/skills';
import type { BotJobs } from './delegate';
import { mainOnly } from './main';
import { mcpIds } from './mcp';
import { taskTriggers } from '../../../shared/triggers/list';
import { alsoSchema } from '../../tasks/tasks_also_schema';
import { triggerSchema } from '../../tasks/tasks_trigger_schema';
import { OWN_SKILL_HARNESS } from '../../../shared/skills_types';

// One background task of a bot.
export const taskProperties = z.strictObject({
	id: z.string().optional().describe('On update, the id of a task the bot has, from action show: the task stays that task, with its runs and, for a web request, its address. Left out, the task is new.'),
	text: z.string().trim().min(1).max(BOT_TASK_MAX).describe('What to do, written in full because nobody is there to explain it.'),
	trigger: triggerSchema.optional().describe('What starts it; left out, it runs only when the user or you start it.'),
	also: alsoSchema.optional(),
	harness: z
		.strictObject({
			id: z.string().min(1).describe('The coding agent by id, such as claude or opencode.'),
			modelId: z.string().min(1).optional().describe("One of that agent's models; left out, the agent's own in Settings > Coding."),
			effort: z.enum(CODING_THINKING_LEVELS).optional().describe("How hard it thinks; left out, as for modelId."),
			toolMode: z.enum(['coding', 'auto']).optional().describe("coding: it asks first; auto: it changes files and runs commands without asking. When left out, action task keeps the one the task has; else it is the agent's own in Settings > Coding."),
		})
		.optional()
		.describe("The coding agent the task runs on in place of the bot's model, with its own tools for files and commands. Left out, the bot's model; set it when the user names a coding agent for this task. Never together with model."),
	model: z
		.strictObject({ providerId: z.string().min(1), modelId: z.string().min(1) })
		.optional()
		.describe("The model the task runs on, in place of the bot's. Left out, the bot's model; set it only when the user names another model for this task. Never together with harness."),
	effort: z.enum(MODEL_REASONING_EFFORTS).optional().describe("With model: how hard it thinks; left out, the bot's effort when it is the bot's model, else the model's own."),
	disabled: z.boolean().optional().describe('true switches the task off: it starts neither by itself nor by hand, and a run at work stops; false switches it on again. Only when the user asks.'),
});

export const botProperties = z.strictObject({
	name: z.string().trim().min(1).max(BOT_NAME_MAX).optional().describe('The bot name; required to create.'),
	description: z
		.string()
		.max(BOT_DESCRIPTION_MAX)
		.optional()
		.describe(
			"The bot's instructions, addressed to it as you: who it is, what it does, how it answers and what it hands back. It works from them on every turn; the user sees them as What it does, and other bots read the first lines to decide what to ask it. Required to create."
		),
	detail: z
		.string()
		.trim()
		.max(BOT_DETAIL_MAX)
		.optional()
		.describe("The bot's specialization in a word or two, such as Developer, Researcher or Social media; shown with its name. On update an empty text removes it."),
	image: z.string().regex(BOT_IMAGE).optional().describe('The avatar picture by name, such as developer or researcher; required to create.'),
	picture: z
		.string()
		.max(BOT_PICTURE_MAX)
		.optional()
		.describe("The avatar as a picture of the user's own, shown in place of the named one: the absolute path of a png, jpg, gif, webp or avif file, such as one made with the media or create_image tool. On update, image puts the named picture back."),
	color: z.string().regex(/^#[0-9a-f]{6}$/i).optional().describe('The avatar background, #rrggbb; required to create.'),
	shadow: z.enum(['none', 'soft', 'hard', 'glow']).optional().describe('The avatar shadow; none when left out on create.'),
	tasks: z
		.array(
			taskProperties
		)
		.max(20)
		.optional()
		.describe('The background tasks the bot does by itself, each in a chat of its own. On update the list replaces the tasks the bot has, so give every task that stays with its id, changed or not; an empty list removes them.'),
	model: z.strictObject({ providerId: z.string().min(1), modelId: z.string().min(1) }).optional().describe("The bot's model, which answers in its chats unless a send or a background task names a coding agent; the app default when left out."),
	transcription: z
		.strictObject({ providerId: z.string().min(1), modelId: z.string().min(1) })
		.optional()
		.describe("The speech-to-text model that writes down what the user dictates in the bot's chats; the one in Settings when left out."),
	effort: z.enum(MODEL_REASONING_EFFORTS).optional(),
	skills: z.array(z.string()).optional().describe('Skills the bot may load, by name; none when left out on create.'),
	tools: z
		.array(z.string())
		.optional()
		.describe(
			`Every tool the bot has; required to create, and it has no other. Give it only what its work needs. In a chat on a coding agent the agent brings its own tools for files, commands and the web, and of these only the bot and terminal functions apply. A bot has one tool per function of each of your tools: a tool id of yours, such as use_web_browser, gives all its functions, a function's id only that one. A function that needs another, such as web_browser_click its snapshot, brings it along. The ids: ${BOT_TOOL_IDS.join(', ')}. Memory, asking the user, the other bots (${BOT_ALWAYS_TOOLS.join(', ')}), its own background tasks and the skill tool come by themselves.`
		),
	mcp: z.array(z.string()).optional().describe('The MCP tools the bot may use, each as mcp__<server id>__<tool name>, the id the tool has in your own tool list; none when left out.'),
	toolsAsk: z.array(z.string()).optional().describe('Tool ids that ask the user first in a chat with them; in background work they run without asking.'),
	online: z.boolean().optional().describe("Other users' bots may hand it tasks."),
	disabled: z
		.boolean()
		.optional()
		.describe('Switches the bot off: none of its background tasks start, and nobody, you included, can write to it, start it or hand it work. On update true also stops all it works on, and false switches it on again. Set it only when the user asks.'),
	folder: z
		.string()
		.min(1)
		.max(1000)
		.nullable()
		.optional()
		.describe('The absolute path of an existing folder the bot works in, in place of the workspace files; the workspace files when left out. On update, null puts it back on the workspace files.'),
});

// One change to one bot: the bot by its current name, and only the fields that change.
export const botUpdate = z.strictObject({
	name: z.string().trim().min(1).describe('The current name of the bot to change.'),
	properties: botProperties
		.refine((fields) => Object.keys(fields).length > 0, 'properties needs at least one field to change.')
		.describe('Only the fields to change.'),
});

// Makes, changes or deletes the listed bots in the current workspace, from the main chat only.
// Every entry is checked before any is saved, so a bad one leaves nothing half done.
export async function manage(
	action: 'create' | 'update' | 'delete',
	{
		bots: list = [],
		updates = [],
		names = [],
	}: { bots?: readonly z.infer<typeof botProperties>[]; updates?: readonly z.infer<typeof botUpdate>[]; names?: readonly string[] },
	{ stopBot, stopTask, dropShells }: Pick<BotJobs, 'dropShells' | 'stopBot' | 'stopTask'>
): Promise<unknown> {
	mainOnly(action);
	const workspace = currentWorkspace();
	const checkImage = (image: string | undefined): void => {
		if (image && !existsSync(path.join(resourceRoot(), 'resources/bots', `${image}.${image.includes('-') ? 'svg' : 'png'}`)))
			throw new Error(`${action}: there is no avatar picture named "${image}".`);
	};
	const checkPicture = (picture: string | undefined): void => {
		if (picture && (!path.isAbsolute(picture) || !BOT_PICTURE.test(picture) || !existsSync(picture)))
			throw new Error(`${action}: picture must be the absolute path of an existing png, jpg, gif, webp or avif file.`);
	};
	const checkSkills = (skills: readonly string[] | undefined): void => {
		if (!skills?.length) return;
		const known = createSkillRegistrySnapshot(OWN_SKILL_HARNESS).skills.map((skill) => skill.name);
		const unknown = skills.filter((name) => !known.includes(name));
		if (unknown.length) throw new Error(`${action}: no skill is named ${unknown.map((name) => `"${name}"`).join(', ')}. Use skill action list.`);
	};
	const checkTools = (tools: readonly string[] | undefined): void => {
		const unknown = (tools ?? []).filter((id) => !botIds([id]).some((own) => BOT_TOOL_IDS.includes(own)));
		if (unknown.length) throw new Error(`${action}: a bot cannot be given ${unknown.map((id) => `"${id}"`).join(', ')} in tools. It takes ${BOT_TOOL_IDS.join(', ')}, or a tool id of yours for all its functions; MCP tools go in mcp.`);
	};
	const askIds = (ids: readonly string[] | undefined, kept: readonly string[] = []): string[] | undefined => {
		const unknown = (ids ?? []).filter((id) => !id.startsWith('mcp__') && !kept.includes(id) && !botIds([id]).some((own) => BOT_TOOL_IDS.includes(own) || BOT_SPLITS.some((split) => split.id === own)));
		if (unknown.length) throw new Error(`${action}: no tool of a bot has the id ${unknown.map((id) => `"${id}"`).join(', ')}, so it cannot ask first.`);
		return ids?.flatMap((id) => (id.startsWith('mcp__') ? mcpIds([id], kept) : [id]));
	};
	const bots = workspaceBots(workspace.id);
	const changed = (): void => {
		listenBots();
		sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
	};
	if (action === 'create') {
		if (list.length === 0) throw new Error('create: bots needs at least one bot.');
		const taken = new Set(bots.map((item) => item.name.toLowerCase()));
		const inputs = list.map(({ name, description, image, color, shadow, picture, ...rest }) => {
			if (!name || !description || !image || !color || !rest.tools)
				throw new Error('create: each bot needs name, description, image, color and tools.');
			if (taken.has(name.toLowerCase())) throw new Error(`create: a bot named "${name}" already exists.`);
			taken.add(name.toLowerCase());
			checkImage(image);
			checkPicture(picture);
			checkSkills(rest.skills);
			checkTools(rest.tools);
			if (rest.tasks?.some((task) => task.id)) throw new Error('create: a new bot has no tasks yet, so leave id out of its tasks.');
			return checkBot({ skills: [], ...rest, folder: rest.folder ?? undefined, tools: rest.tools && withNeeds(rest.tools), mcp: rest.mcp && mcpIds(rest.mcp), toolsAsk: askIds(rest.toolsAsk), name, description, avatar: { from: color, to: color, angle: 0, shadow: shadow ?? 'none', image, ...(picture ? { file: picture } : {}) } });
		});
		const made = inputs.map((input) => createBot(input));
		changed();
		return made.map(({ name, id }) => ({ name, id }));
	}
	const find = (target: string | undefined) => {
		const found = bots.find((item) => item.name.toLowerCase() === target?.toLowerCase());
		if (!found) throw new Error(`${action}: no bot is named "${target ?? ''}". Use action list.`);
		return found;
	};
	if (action === 'delete') {
		if (names.length === 0) throw new Error('delete: names needs at least one bot name.');
		// Every name is found before any bot is removed.
		const doomed = [...new Set(names.map(find))];
		for (const item of doomed) {
			await stopBot(item.id);
			await dropShells(item.id);
			await removeBot(item.id);
		}
		changed();
		return { deleted: doomed.map((item) => item.name) };
	}
	if (updates.length === 0) throw new Error('update: updates needs at least one bot.');
	const edits = updates.map(({ name: target, properties: { name, description, image, color, shadow, picture, ...rest } }) => {
		const current = find(target);
		// An id names one of this bot's own tasks; any other would take another task's place.
		const stranger = rest.tasks?.find((task) => task.id && !current.tasks?.some((item) => item.id === task.id));
		if (stranger) throw new Error(`update: the bot "${current.name}" has no task with the id "${stranger.id}". Use action show.`);
		checkImage(image);
		checkPicture(picture);
		checkSkills(rest.skills);
		checkTools(rest.tools);
		const input = {
			name: name ?? current.name,
			description: description ?? current.description,
			detail: current.detail,
			model: current.model,
			effort: rest.model && (rest.model.modelId !== current.model?.modelId || rest.model.providerId !== current.model.providerId) ? undefined : current.effort,
			transcription: current.transcription,
			skills: botSkills(current),
			online: current.online,
			disabled: current.disabled,
			tasks: current.tasks,
			...rest,
			mcp: rest.mcp ? mcpIds(rest.mcp, current.mcp) : current.mcp,
			toolsAsk: rest.toolsAsk ? askIds(rest.toolsAsk, botIds(current.toolsAsk)) : botIds(current.toolsAsk),
			tools: rest.tools ? withNeeds(rest.tools) : botTools(current),
			folder: rest.folder === null ? undefined : (rest.folder ?? current.folder),
			// A model given takes the place of a voice model.
			voice: rest.model ? undefined : current.voice,
			avatar: {
				...current.avatar,
				...(color ? { from: color, to: color, angle: 0 } : {}),
				...(shadow ? { shadow } : {}),
				...(image ? { image, file: undefined } : {}),
				...(picture ? { file: picture } : {}),
			},
		};
		if (checkBot(input, current.folder).tasks?.some((task) => taskTriggers(task).some((trigger) => trigger.kind === 'event' && trigger.bot === current.id)))
			throw new Error(`update: the bot "${current.name}" cannot wait for itself: its own work never starts its tasks.`);
		if (nameTaken(bots, workspace.id, input.name, current.id)) throw new Error(`update: a bot named "${input.name}" already exists.`);
		return { id: current.id, input };
	});
	if (new Set(edits.map((edit) => edit.id)).size !== edits.length) throw new Error('update: a bot is named more than once in updates.');
	if (new Set(edits.map((edit) => edit.input.name.toLowerCase())).size !== edits.length) throw new Error('update: two bots in updates get the same name.');
	const saved = edits.map(({ id, input }) => updateBot(id, input));
	changed();
	for (const bot of saved) {
		const before = bots.find((item) => item.id === bot.id);
		if (bot.disabled && !before?.disabled) await stopBot(bot.id);
		for (const task of bot.tasks ?? []) if (task.disabled && !before?.tasks?.find((item) => item.id === task.id)?.disabled) stopTask(task.id);
	}
	return saved.map(({ name, id, disabled }) => ({ name, id, ...(disabled ? { disabled } : {}) }));
}
