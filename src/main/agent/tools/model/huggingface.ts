import { InferenceClient } from '@huggingface/inference';
import { z } from 'zod';
import type { PublicProvider } from '../../../../shared/provider_types';
import { getProvider } from '../../../settings_store';
import { saveMedia } from '../../../shared/media';
import { mediaAccess } from '../../permissions/media_access';
import type { Tool } from '../../types';
import { inlineFiles } from '../media/inline';
import { tool } from '../tool';

const TASKS = {
	'audio-classification': 'audioClassification',
	'audio-to-audio': 'audioToAudio',
	'automatic-speech-recognition': 'automaticSpeechRecognition',
	'chat-completion': 'chatCompletion',
	'document-question-answering': 'documentQuestionAnswering',
	'feature-extraction': 'featureExtraction',
	'fill-mask': 'fillMask',
	'image-classification': 'imageClassification',
	'image-segmentation': 'imageSegmentation',
	'image-text-to-image': 'imageTextToImage',
	'image-text-to-video': 'imageTextToVideo',
	'image-to-image': 'imageToImage',
	'image-to-text': 'imageToText',
	'image-to-video': 'imageToVideo',
	'object-detection': 'objectDetection',
	'question-answering': 'questionAnswering',
	'sentence-similarity': 'sentenceSimilarity',
	summarization: 'summarization',
	'table-question-answering': 'tableQuestionAnswering',
	'tabular-classification': 'tabularClassification',
	'tabular-regression': 'tabularRegression',
	'text-classification': 'textClassification',
	'text-generation': 'textGeneration',
	'text-ranking': 'textRanking',
	'text-to-audio': 'textToAudio',
	'text-to-image': 'textToImage',
	'text-to-speech': 'textToSpeech',
	'text-to-video': 'textToVideo',
	'token-classification': 'tokenClassification',
	translation: 'translation',
	'visual-question-answering': 'visualQuestionAnswering',
	'zero-shot-classification': 'zeroShotClassification',
	'zero-shot-image-classification': 'zeroShotImageClassification',
} as const;

type TaskCall = (args: Record<string, unknown>, options: { signal?: AbortSignal }) => Promise<unknown>;

export function huggingFaceTool(provider: PublicProvider): Tool {
	return tool({
		id: `mdl__${provider.id}__run_task`,
		category: 'integration',
		name: `${provider.name}: run task`,
		description: `Run any ${provider.name} Inference Providers task (https://huggingface.co/tasks) on any Hub model an inference provider serves, e.g. classification, detection, segmentation, translation, summarization, question answering, image/video/audio generation and editing. Text inputs go in \`inputs\`; for "chat-completion" pass the chat messages array as \`inputs\`. Put an input image or audio file path in \`file\`: it becomes \`inputs\`, or \`inputs.image\` when \`inputs\` is an object (visual and document question answering). Task-specific settings, such as the prompt for image-to-image, go in \`parameters\`. Generated media is saved in ~/.kucedr/library and its path returned; other results return as JSON.`,
		inputSchema: z.object({
			task: z.enum(Object.keys(TASKS) as [keyof typeof TASKS, ...(keyof typeof TASKS)[]]),
			model: z.string().min(1).describe('Hub model id, e.g. "facebook/detr-resnet-50".'),
			inputs: z.unknown().optional().describe('Task input: text, an object, or chat messages.'),
			file: z.string().optional().describe('Path to an input image or audio file.'),
			parameters: z.record(z.string(), z.unknown()).optional(),
			provider: z
				.string()
				.optional()
				.describe('Inference provider, e.g. "fal-ai"; defaults to "auto".'),
		}),
		capability: { effects: ['external', 'paid'] },
		access: () => mediaAccess(),
		execute: async ({ task, model, inputs, file, parameters, provider: route }, signal) => {
			const apiKey = getProvider(provider.id)?.apiKey.trim();
			if (!apiKey) throw new Error(`${provider.name} API key not configured.`);
			let value = inputs;
			if (file) {
				const dataUrl = (await inlineFiles(file, 'url')) as string;
				const [header, base64] = dataUrl.split(',');
				const blob = new Blob([Buffer.from(base64, 'base64')], {
					type: header.slice(5, header.indexOf(';')),
				});
				value = value && typeof value === 'object' && !Array.isArray(value) ? { ...value, image: blob } : blob;
			}
			const client = new InferenceClient(apiKey);
			const call = (client[TASKS[task]] as TaskCall).bind(client);
			const args =
				task === 'chat-completion'
					? { model, provider: route ?? 'auto', messages: value, ...parameters }
					: { model, provider: route ?? 'auto', inputs: value, parameters };
			const result = await call(args, { signal });
			if (!(result instanceof Blob)) return result;
			const mimeType = result.type.split(';')[0] || 'application/octet-stream';
			const path = await saveMedia(
				task,
				mimeType.split('/')[1]?.split('+')[0] || 'bin',
				Buffer.from(await result.arrayBuffer()).toString('base64'),
				undefined,
				signal
			);
			return { path, mimeType };
		},
	});
}
