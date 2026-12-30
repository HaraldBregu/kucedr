import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { MODEL_REASONING_EFFORTS } from '../../shared/agent_types';
import {
	BOT_DESCRIPTION_MAX,
	BOT_DETAIL_MAX,
	BOT_IMAGE,
	BOT_NAME_MAX,
	BOT_PICTURE_MAX,
	type Bot,
	type BotInput,
} from '../../shared/bot';
import { botSkills } from '../../shared/bot_skills';
import { botTools } from '../../shared/bot_tools';
import { taskTriggers } from '../../shared/triggers/list';
import { mapTriggers } from '../../shared/triggers/map';
import { realPath } from '../shared/real_path';
import { currentWorkspace } from '../workspaces/current';
import { checkFolder } from './folder';
import { checkTask } from './task';
import { workspaceBots } from './workspace';
import { phrase } from '../phrase';

const SHADOWS = ['none', 'soft', 'hard', 'glow'];
const COLOR = /^#[0-9a-f]{6}$/i;

// saved: the folder the bot has already. Left as it is, it may be gone or no longer allowed by now, which every run checks for itself.
export function checkBot(input: BotInput, saved?: string): Omit<Bot, 'id' | 'createdAt' | 'workspace' | 'status' | 'runs'> {
	const name = typeof input?.name === 'string' ? input.name.trim() : '';
	if (!name || name.length > BOT_NAME_MAX) throw new Error(phrase('botNameRule'));
	const detail = input.detail === undefined ? '' : typeof input.detail === 'string' ? input.detail.trim() : undefined;
	if (detail === undefined || detail.length > BOT_DETAIL_MAX) throw new Error(phrase('botDetailRule'));
	if (typeof input.description !== 'string' || input.description.length > BOT_DESCRIPTION_MAX)
		throw new Error(phrase('botDescriptionRule'));
	const { avatar, model, voice, transcription } = input;
	if (
		!avatar ||
		!COLOR.test(avatar.from) ||
		!COLOR.test(avatar.to) ||
		typeof avatar.angle !== 'number' ||
		!SHADOWS.includes(avatar.shadow) ||
		(avatar.image !== undefined && !BOT_IMAGE.test(avatar.image)) ||
		(avatar.file !== undefined && (typeof avatar.file !== 'string' || avatar.file.length > BOT_PICTURE_MAX))
	)
		throw new Error('Invalid bot avatar.');
	if (model && (typeof model.providerId !== 'string' || typeof model.modelId !== 'string'))
		throw new Error('Invalid bot model.');
	if (voice && (typeof voice.providerId !== 'string' || typeof voice.modelId !== 'string'))
		throw new Error('Invalid bot voice model.');
	if (transcription && (typeof transcription.providerId !== 'string' || typeof transcription.modelId !== 'string'))
		throw new Error('Invalid bot transcription model.');
	if (input.effort !== undefined && !MODEL_REASONING_EFFORTS.includes(input.effort)) throw new Error('Invalid bot effort.');
	if (input.skills !== undefined && (!Array.isArray(input.skills) || input.skills.some((name) => typeof name !== 'string')))
		throw new Error('Invalid bot skills.');
	if ([input.tools, input.toolsOff, input.toolsAsk].some((ids) => ids !== undefined && (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string'))))
		throw new Error('Invalid bot tools.');
	if (input.mcp !== undefined && (!Array.isArray(input.mcp) || input.mcp.some((id) => typeof id !== 'string')))
		throw new Error('Invalid bot MCP tools.');
	const kept = saved !== undefined && input.folder === saved;
	if (
		!kept &&
		input.folder !== undefined &&
		(typeof input.folder !== 'string' || !path.isAbsolute(input.folder) || !existsSync(input.folder) || !statSync(input.folder).isDirectory())
	)
		throw new Error(phrase('botFolderRule'));
	const folder = kept ? saved : input.folder ? realPath(input.folder) : undefined;
	if (folder && !kept) checkFolder(folder);
	if (input.tasks !== undefined && (!Array.isArray(input.tasks) || input.tasks.length > 20))
		throw new Error(phrase('botTaskLimit'));
	const listed = (input.tasks ?? []).map((task) => checkTask(task, folder));
	const tasks = listed.map((task) =>
		mapTriggers(task, (trigger) => {
			const placed = trigger.kind === 'task' && /^\d+$/.test(trigger.task) ? listed[Number(trigger.task) - 1] : undefined;
			if (placed === task) throw new Error(phrase('taskWaitsSelf'));
			return trigger.kind === 'task' && placed ? { ...trigger, task: placed.id } : trigger;
		})
	);
	const skills = botSkills(input);
	if (new Set(tasks.map((task) => task.id)).size !== tasks.length) throw new Error('Invalid background tasks.');
	const known = new Set([...tasks, ...workspaceBots(currentWorkspace().id).flatMap((bot) => bot.tasks ?? [])].map((task) => task.id));
	if (tasks.flatMap(taskTriggers).some((trigger) => trigger.kind === 'task' && !known.has(trigger.task))) throw new Error(phrase('taskTaskMissing'));
	return {
		name,
		...(detail ? { detail } : {}),
		description: input.description.trim(),
		avatar: {
			from: avatar.from,
			to: avatar.to,
			angle: avatar.angle % 360,
			shadow: avatar.shadow,
			...(avatar.image ? { image: avatar.image } : {}),
			...(avatar.file ? { file: avatar.file } : {}),
		},
		...(voice?.providerId && voice.modelId
			? { voice: { providerId: voice.providerId, modelId: voice.modelId } }
			: {
					...(model?.providerId && model.modelId ? { model: { providerId: model.providerId, modelId: model.modelId } } : {}),
					...(input.effort ? { effort: input.effort } : {}),
				}),
		...(transcription?.providerId && transcription.modelId ? { transcription: { providerId: transcription.providerId, modelId: transcription.modelId } } : {}),
		...(skills ? { skills: [...new Set(skills)] } : {}),
		tools: botTools(input),
		...(input.mcp?.length ? { mcp: [...new Set(input.mcp)] } : {}),
		...(input.toolsAsk?.length ? { toolsAsk: [...new Set(input.toolsAsk)] } : {}),
		...(folder ? { folder } : {}),
		...(input.online === true ? { online: true } : {}),
		...(input.disabled === true ? { disabled: true } : {}),
		...(tasks.length ? { tasks } : {}),
	};
}
