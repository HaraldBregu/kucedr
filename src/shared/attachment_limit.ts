import type { PromptAttachmentRule } from './model_types';

type LimitKey =
	| 'attachmentOverLimit'
	| 'attachmentTooMany'
	| 'attachmentsOverLimit'
	| `attachmentKind_${PromptAttachmentRule['kind']}`;

export function attachmentLimitError(
	files: readonly { readonly name: string; readonly size: number }[],
	rules: readonly PromptAttachmentRule[],
	say: (key: LimitKey, values?: Record<string, unknown>) => string
): string | undefined {
	const megabytes = (bytes: number): string => `${Number((bytes / 1024 / 1024).toFixed(1))} MB`;
	for (const rule of rules) {
		const kind = say(`attachmentKind_${rule.kind}`);
		const matched = files.filter((file) =>
			rule.extensions.includes(file.name.slice(file.name.lastIndexOf('.')).toLowerCase())
		);
		const large = matched.find((file) => rule.maxBytes !== undefined && file.size > rule.maxBytes);
		if (large && rule.maxBytes !== undefined)
			return say('attachmentOverLimit', { name: large.name, limit: megabytes(rule.maxBytes), kind });
		if (rule.maxFiles !== undefined && matched.length > rule.maxFiles)
			return say('attachmentTooMany', { limit: rule.maxFiles, kind });
		const total = matched.reduce((sum, file) => sum + file.size, 0);
		if (rule.maxTotalBytes !== undefined && total > rule.maxTotalBytes)
			return say('attachmentsOverLimit', { limit: megabytes(rule.maxTotalBytes), kind });
	}
	return undefined;
}
