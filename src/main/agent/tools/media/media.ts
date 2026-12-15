import { z } from 'zod';
import type { RuntimeEvent, Tool } from '../../types';
import { tool } from '../tool';
import { modelOptions } from './options';
import { inlineFiles } from './inline';
import { mediaAccess } from '../../permissions/media_access';
import { createMedia } from './create';

const KINDS = ['image', 'video', 'sound'] as const;

export function mediaTool(trace?: (event: RuntimeEvent) => void): Tool {
	const models = {
		image: modelOptions('image', 'text-to-image'),
		video: modelOptions('video', 'text-to-video'),
		sound: modelOptions('sound', 'text-to-audio'),
	};
	const configured = KINDS.filter((kind) => models[kind].model)
		.map((kind) => `${kind}: ${models[kind].model}`)
		.join(', ');
	const optionFields: Record<string, z.ZodType> = Object.fromEntries(
		KINDS.filter((kind) => Object.keys(models[kind].shape).length > 0).map((kind) => [
			kind,
			z
				.object(models[kind].shape)
				.optional()
				.describe(`Model options for kind ${kind}. Only set them when the user asks for them; omitted options use the configured settings.`),
		])
	);
	return tool({
		id: 'media',
		category: 'media',
		name: 'Create media',
		description: `Generate images, video or sound from a text prompt with the configured provider${configured ? ` (${configured})` : ''}. kind image makes one to three images; video makes one video and can take several minutes; sound makes music or a sound effect. Files are saved in ~/.kucedr/library by default and their absolute paths returned. Images are shown to the user automatically; to reference a file in markdown, use its returned path. Set model options only when the user asks for them.`,
		inputSchema: z.object({
			kind: z.enum(KINDS),
			prompt: z.string().min(1).describe('Text prompt describing what to generate.'),
			count: z
				.number()
				.int()
				.min(1)
				.max(3)
				.default(1)
				.describe('image: number of images to generate, from 1 to 3. Defaults to 1.'),
			directory: z
				.string()
				.optional()
				.describe(
					'Optional directory to save the file in, relative to the agent workspace. Absolute paths are supported and ~ expands to the user home. Defaults to ~/.kucedr/library; only set it when the user asks for a specific location.'
				),
			...optionFields,
		}),
		access: ({ directory }) => mediaAccess(directory),
		execute: async ({ kind, prompt, count, directory, ...rest }, signal) => {
			const options = (await inlineFiles(
				((rest as Record<string, unknown>)[kind] as Record<string, unknown> | undefined) ?? {}
			)) as Record<string, unknown>;
			return createMedia(kind, { prompt, count, directory, options }, models[kind], trace, signal);
		},
	});
}
