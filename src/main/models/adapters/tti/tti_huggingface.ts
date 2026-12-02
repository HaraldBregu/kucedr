import { InferenceClient } from '@huggingface/inference';
import { blobToBase64 } from '../huggingface/base64';
import { splitOptions } from '../huggingface/split';
import { isUnauthorized } from '../huggingface/unauthorized';
import { ImageProviderAuthError } from './tti_errors';
import type { ImageAdapter, ImageProviderSpec } from './tti_types';

export function createHuggingFaceImageAdapter(spec: ImageProviderSpec): ImageAdapter {
	if (!spec.apiKey) throw new ImageProviderAuthError(`${spec.name} API key not configured.`);
	const client = new InferenceClient(spec.apiKey);

	return {
		async generate(request) {
			const { provider, parameters } = splitOptions(request.options);
			try {
				const blob = request.source
					? await client.imageToImage(
							{
								model: request.modelId,
								provider: provider as 'auto',
								inputs: new Blob([Buffer.from(request.source.base64, 'base64')], {
									type: request.source.mimeType,
								}),
								parameters: { ...parameters, prompt: request.prompt },
							},
							{ signal: request.signal }
						)
					: await client.textToImage(
							{
								model: request.modelId,
								provider: provider as 'auto',
								inputs: request.prompt,
								parameters,
							},
							{ signal: request.signal, outputType: 'blob' }
						);
				return blobToBase64(blob, 'image/png');
			} catch (error) {
				if (isUnauthorized(error)) throw new ImageProviderAuthError((error as Error).message);
				throw error;
			}
		},
	};
}
