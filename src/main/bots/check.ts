import type { BotInput } from '../../shared/bot';

const SHADOWS = ['none', 'soft', 'hard', 'glow'];
const COLOR = /^#[0-9a-f]{6}$/i;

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
		!SHADOWS.includes(avatar.shadow)
	)
		throw new Error('Invalid bot avatar.');
	if (model && (typeof model.providerId !== 'string' || typeof model.modelId !== 'string'))
		throw new Error('Invalid bot model.');
	if (!Array.isArray(input.toolsOff) || input.toolsOff.some((id) => typeof id !== 'string'))
		throw new Error('Invalid bot tools.');
	return {
		name,
		prompt: input.prompt.trim(),
		avatar: { from: avatar.from, to: avatar.to, angle: avatar.angle % 360, shadow: avatar.shadow },
		...(model?.providerId && model.modelId ? { model: { providerId: model.providerId, modelId: model.modelId } } : {}),
		toolsOff: [...new Set(input.toolsOff)],
	};
}
