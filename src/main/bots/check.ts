import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { MODEL_REASONING_EFFORTS } from '../../shared/agent_types';
import {
	BOT_DESCRIPTION_MAX,
	BOT_DETAIL_MAX,
	BOT_NAME_MAX,
	BOT_PICTURE_MAX,
	type Bot,
	type BotInput,
} from '../../shared/bot';
import { botSkills } from '../../shared/bot_skills';
import { botTools } from '../../shared/bot_tools';
import { CODING_THINKING_LEVELS } from '../../shared/coding_types';
import { terminalPrograms } from '../../shared/terminal';
import { codingHarnesses } from '../coding/harnesses';
import { realPath } from '../shared/real_path';
import { checkFolder } from './folder';
import { checkTask } from './task';

const SHADOWS = ['none', 'soft', 'hard', 'glow'];
const COLOR = /^#[0-9a-f]{6}$/i;
const IMAGE = /^[a-z]{1,40}$/;

export function checkBot(input: BotInput): Omit<Bot, 'id' | 'createdAt' | 'workspace' | 'status' | 'runs'> {
	const name = typeof input?.name === 'string' ? input.name.trim() : '';
	if (!name || name.length > BOT_NAME_MAX) throw new Error('A bot needs a name of at most 60 characters.');
	const detail = input.detail === undefined ? '' : typeof input.detail === 'string' ? input.detail.trim() : undefined;
	if (detail === undefined || detail.length > BOT_DETAIL_MAX) throw new Error("A bot's detail must be at most 60 characters.");
	if (typeof input.description !== 'string' || input.description.length > BOT_DESCRIPTION_MAX)
		throw new Error('What the bot does must be at most 20,000 characters.');
	const { avatar, model, harness, voice, transcription } = input;
	if (
		!avatar ||
		!COLOR.test(avatar.from) ||
		!COLOR.test(avatar.to) ||
		typeof avatar.angle !== 'number' ||
		!SHADOWS.includes(avatar.shadow) ||
		(avatar.image !== undefined && !IMAGE.test(avatar.image)) ||
		(avatar.file !== undefined && (typeof avatar.file !== 'string' || avatar.file.length > BOT_PICTURE_MAX))
	)
		throw new Error('Invalid bot avatar.');
	if (model && (typeof model.providerId !== 'string' || typeof model.modelId !== 'string'))
		throw new Error('Invalid bot model.');
	if (voice && (typeof voice.providerId !== 'string' || typeof voice.modelId !== 'string'))
		throw new Error('Invalid bot voice model.');
	if (transcription && (typeof transcription.providerId !== 'string' || typeof transcription.modelId !== 'string'))
		throw new Error('Invalid bot transcription model.');
	if (
		harness &&
		(!codingHarnesses().some((entry) => entry.info.id === harness.id) ||
			(harness.modelId !== undefined && typeof harness.modelId !== 'string') ||
			(harness.effort !== undefined && !CODING_THINKING_LEVELS.includes(harness.effort)) ||
			(harness.toolMode !== undefined && harness.toolMode !== 'coding' && harness.toolMode !== 'auto') ||
			[harness.plan, harness.fast, harness.ultra, harness.worktree, harness.terminal].some((mode) => mode !== undefined && typeof mode !== 'boolean') ||
			(harness.retries !== undefined && (!Number.isInteger(harness.retries) || harness.retries < 1 || harness.retries > 50)))
	)
		throw new Error('Invalid bot coding agent.');
	if (input.effort !== undefined && !MODEL_REASONING_EFFORTS.includes(input.effort)) throw new Error('Invalid bot effort.');
	if (input.skills !== undefined && (!Array.isArray(input.skills) || input.skills.some((name) => typeof name !== 'string')))
		throw new Error('Invalid bot skills.');
	if ([input.tools, input.toolsOff, input.toolsAsk].some((ids) => ids !== undefined && (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string'))))
		throw new Error('Invalid bot tools.');
	if (input.mcp !== undefined && (!Array.isArray(input.mcp) || input.mcp.some((id) => typeof id !== 'string')))
		throw new Error('Invalid bot MCP tools.');
	if (
		input.folder !== undefined &&
		(typeof input.folder !== 'string' || !path.isAbsolute(input.folder) || !existsSync(input.folder) || !statSync(input.folder).isDirectory())
	)
		throw new Error("A bot's folder must be the absolute path of an existing folder.");
	const folder = input.folder ? realPath(input.folder) : undefined;
	if (folder) checkFolder(folder);
	if (input.tasks !== undefined && (!Array.isArray(input.tasks) || input.tasks.length > 20))
		throw new Error('A bot can have at most 20 background tasks.');
	const tasks = (input.tasks ?? []).map((task) => checkTask(task, folder));
	const skills = botSkills(input);
	if (new Set(tasks.map((task) => task.id)).size !== tasks.length) throw new Error('Invalid background tasks.');
	// A task picks within the bot's kind: a model on a bot on a model, a coding agent on one on an agent, a program on a terminal bot.
	if (tasks.some((task) => (task.model && harness) || (task.harness && !harness)))
		throw new Error(harness ? 'A bot on a coding agent runs its tasks on a coding agent, not a model.' : 'A bot on a model runs its tasks on a model, not a coding agent.');
	if (harness?.terminal && tasks.some((task) => task.harness && !terminalPrograms.some((name) => name === task.harness?.id)))
		throw new Error(`A terminal bot's task runs on one of ${terminalPrograms.join(', ')}.`);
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
		...(harness
			? { harness: { id: harness.id, ...(harness.modelId ? { modelId: harness.modelId } : {}), ...(harness.effort ? { effort: harness.effort } : {}), ...(harness.toolMode ? { toolMode: harness.toolMode } : {}), ...(harness.plan ? { plan: true } : {}), ...(harness.fast ? { fast: true } : {}), ...(harness.ultra ? { ultra: true } : {}), ...(harness.worktree && !harness.terminal ? { worktree: true } : {}), ...(harness.terminal ? { terminal: true } : {}), ...(harness.retries ? { retries: harness.retries } : {}) } }
			: voice?.providerId && voice.modelId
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
		...(input.online === true && !harness ? { online: true } : {}),		...(tasks.length ? { tasks } : {}),
	};
}
