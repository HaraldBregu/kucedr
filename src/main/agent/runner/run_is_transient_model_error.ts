import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

const TRANSIENT_CODES: readonly unknown[] = [
	'ECONNRESET',
	'ETIMEDOUT',
	'EAI_AGAIN',
	'rate_limit_exceeded',
	'server_error',
	'overloaded_error',
	'rate_limit_error',
	'api_error',
];

export function isTransientModelError(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	if (error instanceof OpenAI.APIConnectionError || error instanceof Anthropic.APIConnectionError)
		return !(
			error instanceof OpenAI.APIConnectionTimeoutError ||
			error instanceof Anthropic.APIConnectionTimeoutError
		);
	const candidate = error as { status?: unknown; code?: unknown; type?: unknown; name?: unknown };
	if (candidate.status === 408 || candidate.status === 409 || candidate.status === 429) return true;
	if (typeof candidate.status === 'number' && candidate.status >= 500) return true;
	return (
		TRANSIENT_CODES.includes(candidate.code) ||
		TRANSIENT_CODES.includes(candidate.type) ||
		candidate.name === 'TimeoutError'
	);
}
