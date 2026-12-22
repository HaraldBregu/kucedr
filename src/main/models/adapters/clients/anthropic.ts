import Anthropic from '@anthropic-ai/sdk';
import { sdkFetch } from '../../../shared/sdk_fetch';
import { envHeaders } from './headers';

export function anthropicClient(options: {
	apiKey: string;
	baseURL?: string;
	maxRetries?: number;
}): Anthropic {
	return new Anthropic({
		...options,
		authToken: null,
		defaultHeaders: {
			...(options.baseURL || !process.env.ANTHROPIC_BASE_URL ? envHeaders('ANTHROPIC_CUSTOM_HEADERS') : {}),
			'x-api-key': options.apiKey,
			'anthropic-version': '2023-06-01',
		},
		fetch: sdkFetch,
	});
}
