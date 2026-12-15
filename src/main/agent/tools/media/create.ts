import { createImage } from '../../../models/image';
import { createSound } from '../../../models/sound';
import { createVideo } from '../../../models/video';
import type { RuntimeEvent } from '../../types';
import { saveMedia } from '../../../shared/media';
import { mediaCost } from './cost';

export type MediaKind = 'image' | 'video' | 'sound';

// Generates and saves one video or sound, or count images; images made before a failure are kept.
export async function createMedia(
	kind: MediaKind,
	{ prompt, count, directory, options }: { prompt: string; count: number; directory?: string; options: Record<string, unknown> },
	{ providerId, modelId }: { providerId?: string; modelId?: string },
	trace?: (event: RuntimeEvent) => void,
	signal?: AbortSignal
) {
	const startedAt = Date.now();
	const record = (quantity: Parameters<typeof mediaCost>[2]): void => {
		if (!trace || !providerId || !modelId) return;
		const costMicros = mediaCost(providerId, modelId, quantity);
		trace({
			type: 'model_call_end',
			model: modelId,
			providerId,
			purpose: 'media',
			durationMs: Date.now() - startedAt,
			usage: {
				inputTokens: 0,
				outputTokens: 0,
				...(costMicros === undefined ? {} : { costMicros, currency: 'USD', reportedBy: 'computed' }),
			},
		});
	};
	if (kind === 'video') {
		const { base64, mimeType } = await createVideo({ prompt, options }, signal);
		record({ seconds: duration(options), requests: 1 });
		const ext = mimeType.split('/')[1]?.split('+')[0] || 'mp4';
		return { path: await saveMedia('video', ext, base64, directory, signal), mimeType };
	}
	if (kind === 'sound') {
		const { base64, mimeType } = await createSound({ prompt, options }, signal);
		record({ seconds: duration(options), requests: 1 });
		const ext = mimeType.includes('mpeg') ? 'mp3' : mimeType.split('/')[1]?.split('+')[0] || 'mp3';
		return { path: await saveMedia('sound', ext, base64, directory, signal), mimeType };
	}
	const images: Array<{ path: string; mimeType: string }> = [];
	for (let index = 0; index < count; index++) {
		try {
			const { base64, mimeType } = await createImage({ prompt, options }, signal);
			record({ images: 1 });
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
}

/** The requested clip length in seconds, from whichever option name the model uses. */
function duration(options: Record<string, unknown>): number | undefined {
	const value = options.duration ?? options.duration_seconds ?? options.durationSeconds;
	return typeof value === 'number' && value > 0 ? value : undefined;
}
