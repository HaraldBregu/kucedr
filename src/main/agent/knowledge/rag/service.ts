import { createHash } from 'node:crypto';
import { embeddingEndpoint } from '../../../models/embedding/endpoint';

export function ragService(providerId: string, modelId: string): string {
	const { url } = embeddingEndpoint(providerId, modelId);
	return createHash('sha256')
		.update(JSON.stringify([providerId, modelId, url]))
		.digest('hex');
}
