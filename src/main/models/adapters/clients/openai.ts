import OpenAI from 'openai';
import { sdkFetch } from '../../../shared/sdk_fetch';
import { envHeaders } from './headers';

export function openaiClient(options: {
	apiKey: string;
	baseURL?: string;
	maxRetries?: number;
	defaultHeaders?: Record<string, string | null>;
}): OpenAI {
	return new OpenAI({
		...options,
		organization: null,
		project: null,
		defaultHeaders: {
			...envHeaders('OPENAI_CUSTOM_HEADERS'),
			Authorization: `Bearer ${options.apiKey}`,
			...options.defaultHeaders,
		},
		fetch: sdkFetch,
	});
}
