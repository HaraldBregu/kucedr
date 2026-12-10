import { z } from 'zod';
import { createImage } from '../../../models/image';
import { createSound } from '../../../models/sound';
import { createVideo } from '../../../models/video';
import type { Tool } from '../../types';
import { saveMedia } from '../../../shared/media';
import { tool } from '../tool';
import { modelOptions } from './options';
import { inlineFiles } from './inline';
import { mediaAccess } from '../../permissions/media_access';

const KINDS = ['image', 'video', 'sound'] as const;

export function mediaTool(): Tool {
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
			if (kind === 'video') {
				const { base64, mimeType } = await createVideo({ prompt, options }, signal);
				const ext = mimeType.split('/')[1]?.split('+')[0] || 'mp4';
				return { path: await saveMedia('video', ext, base64, directory, signal), mimeType };
			}
			if (kind === 'sound') {
				const { base64, mimeType } = await createSound({ prompt, options }, signal);
				const ext = mimeType.includes('mpeg') ? 'mp3' : mimeType.split('/')[1]?.split('+')[0] || 'mp3';
				return { path: await saveMedia('sound', ext, base64, directory, signal), mimeType };
			}
			const images: Array<{ path: string; mimeType: string }> = [];
			for (let index = 0; index < count; index++) {
				try {
					const { base64, mimeType } = await createImage({ prompt, options }, signal);
					const ext = mimeType.split('/')[1]?.split('+')[0] || 'png';
					const path = await saveMedia(
						count === 1 ? 'image' : `image-${index + 1}`,
						ext,
						base64,
						directory,
						signal
					);
					images.push({ path, mimeType });
				} catch (error) {
					if (images.length === 0) throw error;
					return {
						path: images[0].path,
						mimeType: images[0].mimeType,
						images,
						error: `Generated ${images.length} of ${count} images: ${error instanceof Error ? error.message : String(error)}`,
					};
				}
			}
			return { path: images[0].path, mimeType: images[0].mimeType, images };
		},
	});
}
