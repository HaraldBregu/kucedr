import type { BotInput } from '../../shared/bot';
import { normalizeCron } from '../tasks/tasks_normalize_cron';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { currentWorkspace } from '../workspaces/current';

const SHADOWS = ['none', 'soft', 'hard', 'glow'];
const COLOR = /^#[0-9a-f]{6}$/i;
const IMAGE = /^[a-z]{1,40}$/;
const EFFORTS = ['none', 'instant', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export function checkBot(input: BotInput): BotInput {
	const name = typeof input?.name === 'string' ? input.name.trim() : '';
	if (!name || name.length > 60) throw new Error('A bot needs a name of at most 60 characters.');
	if (typeof input.prompt !== 'string' || input.prompt.length > 20_000)
		throw new Error('The system prompt must be at most 20,000 characters.');
	const { avatar, model } = input;
	if (
		!avatar ||
		!COLOR.test(avatar.from) ||
		!COLOR.test(avatar.to) ||
		typeof avatar.angle !== 'number' ||
		!SHADOWS.includes(avatar.shadow) ||
		(avatar.image !== undefined && !IMAGE.test(avatar.image)) ||
		(avatar.file !== undefined && (typeof avatar.file !== 'string' || avatar.file.length > 1000))
	)
		throw new Error('Invalid bot avatar.');
	if (model && (typeof model.providerId !== 'string' || typeof model.modelId !== 'string'))
		throw new Error('Invalid bot model.');
	if (input.effort !== undefined && !EFFORTS.includes(input.effort)) throw new Error('Invalid bot effort.');
	if (input.skills !== undefined && (!Array.isArray(input.skills) || input.skills.some((name) => typeof name !== 'string')))
		throw new Error('Invalid bot skills.');
	if (!Array.isArray(input.toolsOff) || input.toolsOff.some((id) => typeof id !== 'string'))
		throw new Error('Invalid bot tools.');
	if (input.toolsAsk !== undefined && (!Array.isArray(input.toolsAsk) || input.toolsAsk.some((id) => typeof id !== 'string')))
		throw new Error('Invalid bot tools.');
	if (input.mcp !== undefined && (!Array.isArray(input.mcp) || input.mcp.some((id) => typeof id !== 'string')))
		throw new Error('Invalid bot MCP servers.');
	const goal = typeof input.goal === 'string' ? input.goal.trim() : '';
	if (goal.length > 4000) throw new Error('The task must be at most 4,000 characters.');
	const schedule = typeof input.schedule === 'string' ? normalizeCron(input.schedule) : '';
	const { trigger } = input;
	if (trigger !== undefined && trigger.kind !== 'start' && (trigger.kind !== 'files' || typeof trigger.folder !== 'string' || trigger.folder.length > 500))
		throw new Error('Invalid bot trigger.');
	if ((schedule || trigger) && !goal) throw new Error('A schedule or a trigger needs a task.');
	if (trigger?.kind === 'files')
		try {
			triggerFolder(currentWorkspace().files, trigger.folder);
		} catch (error) {
			throw new Error(error instanceof Error && !('code' in error) ? error.message : 'The trigger folder was not found in the workspace files.', { cause: error });
		}
	return {
		name,
		prompt: input.prompt.trim(),
		avatar: {
			from: avatar.from,
			to: avatar.to,
			angle: avatar.angle % 360,
			shadow: avatar.shadow,
			...(avatar.image ? { image: avatar.image } : {}),
			...(avatar.file ? { file: avatar.file } : {}),
		},
		...(model?.providerId && model.modelId ? { model: { providerId: model.providerId, modelId: model.modelId } } : {}),
		...(input.effort ? { effort: input.effort } : {}),
		...(input.skills ? { skills: [...new Set(input.skills)] } : {}),
		toolsOff: [...new Set(input.toolsOff)],
		...(input.mcp?.length ? { mcp: [...new Set(input.mcp)] } : {}),
		...(input.toolsAsk?.length ? { toolsAsk: [...new Set(input.toolsAsk)] } : {}),
		...(input.online === true ? { online: true } : {}),
		...(goal ? { goal } : {}),
		...(schedule ? { schedule } : {}),
		...(trigger ? { trigger: trigger.kind === 'files' ? { kind: 'files', folder: trigger.folder.trim() } : { kind: 'start' } } : {}),
	};
}
