import { createHash } from 'node:crypto';
import type { LlmPrefixHashes } from '../../models/adapters/llm';
import type { Message, Tool } from '../types';

function hash(value: unknown): string {
	return createHash('sha256')
		.update(
			JSON.stringify(value, (_key, current: unknown) =>
				current && typeof current === 'object' && !Array.isArray(current)
					? Object.fromEntries(
							Object.entries(current).sort(([left], [right]) => left.localeCompare(right))
						)
					: current
			) ?? ''
		)
		.digest('hex')
		.slice(0, 10);
}

export function prefixHashes(
	systemPrompt: string | undefined,
	tools: readonly Tool[],
	messages: readonly Message[]
): LlmPrefixHashes {
	return {
		tools: hash(
			tools.map((tool) => ({
				id: tool.id,
				description: tool.description,
				schema: tool.schema,
				...(tool.deferred ? { deferred: true } : {}),
			}))
		),
		system: hash(systemPrompt ?? ''),
		messages: messages.map(hash),
	};
}
