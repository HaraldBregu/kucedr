import { z } from 'zod';
import type { RuntimeEvent, Tool } from '../../agent/types';
import { tool } from '../../agent/tools/tool';
import { createMedia, type MediaKind } from '../../agent/tools/media/create';
import { inlineFiles } from '../../agent/tools/media/inline';
import { modelOptions } from '../../agent/tools/media/options';
import { mediaAccess } from '../../agent/permissions/media_access';

const KINDS = {
	image: { capability: 'text-to-image', name: 'Create image', text: 'Generate one to three images from a text prompt' },
	video: { capability: 'text-to-video', name: 'Create video', text: 'Generate one video from a text prompt; it can take several minutes' },
	sound: { capability: 'text-to-audio', name: 'Create sound', text: 'Generate music or a sound effect from a text prompt' },
} as const;

// One kind of media per tool, so a bot is given only the kinds it makes; Settings > Tools > Create media still governs each.
export function mediaKindTool(kind: MediaKind, trace?: (event: RuntimeEvent) => void): Tool {
	const model = modelOptions(kind, KINDS[kind].capability);
	return tool({
		id: `create_${kind}`,
		category: 'media',
		name: KINDS[kind].name,
		description: `${KINDS[kind].text} with the configured model${model.model ? ` (${model.model})` : ''}. The file is saved in ~/.kucedr/library by default and its absolute path returned; it is shown to the user automatically, and to reference it in markdown, use that path. Set options only when asked for them.`,
		inputSchema: z.object({
			prompt: z.string().min(1).describe('Text prompt describing what to generate.'),
			count: z
				.number()
				.int()
				.min(1)
				.max(kind === 'image' ? 3 : 1)
				.default(1)
				.describe(kind === 'image' ? 'Number of images to generate, from 1 to 3. Defaults to 1.' : 'Always 1.'),
			directory: z
				.string()
				.optional()
				.describe(
					'Optional directory to save the file in, relative to the agent workspace. Absolute paths are supported and ~ expands to the user home. Defaults to ~/.kucedr/library; only set it when asked for a specific location.'
				),
			options: z
				.object(model.shape)
				.optional()
				.describe('Model options; omitted options use the configured settings.'),
		}),
		policy: { kind: 'builtin', id: 'media' },
		access: ({ directory }) => mediaAccess(directory),
		execute: async ({ prompt, count, directory, options }, signal) =>
			createMedia(
				kind,
				{ prompt, count, directory, options: (await inlineFiles(options ?? {})) as Record<string, unknown> },
				model,
				trace,
				signal
			),
	});
}
