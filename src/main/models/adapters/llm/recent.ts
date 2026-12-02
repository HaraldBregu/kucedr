import type { LlmTranscriptEntry } from './llm_types';

const KEEP_IMAGES = 3;

/** Keeps only the latest tool images, such as screenshots, so a long computer-use run stays in context. */
export function keepRecentImages(entries: LlmTranscriptEntry[]): LlmTranscriptEntry[] {
	let kept = 0;
	return entries
		.toReversed()
		.map((entry) => {
			if (entry.role !== 'tool' || !entry.content.some((block) => block.type === 'image')) return entry;
			return {
				...entry,
				content: entry.content.flatMap((block) =>
					block.type !== 'image' || kept++ < KEEP_IMAGES
						? [block]
						: [{ type: 'text' as const, text: '[Earlier image removed to save context.]' }]
				),
			};
		})
		.toReversed();
}
