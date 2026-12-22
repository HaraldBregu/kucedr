import type { Tool } from '../types';
import { CONTEXT_BYTES_PER_TOKEN } from './run_model_context_budget';

const MAX_CONTEXT_SHARE = 0.1;
const UNKNOWN_CONTEXT_WINDOW = 128_000;

export function fits(tools: readonly Tool[], contextWindow = UNKNOWN_CONTEXT_WINDOW): boolean {
	const definitions = tools.map(({ id, description, schema }) => ({ name: id, description, schema }));
	return (
		Buffer.byteLength(JSON.stringify(definitions), 'utf8') / CONTEXT_BYTES_PER_TOKEN <=
		contextWindow * MAX_CONTEXT_SHARE
	);
}
