import { AGENT_TEXT_ATTACHMENT_EXTENSIONS } from '../../../shared/agent_files';
import type { AgentPromptInputCapabilities } from '../../../shared/agent_types';
import type { PromptAttachmentRule } from '../../../shared/model_types';
import { codingHarnesses } from '../../coding/harnesses';

// ponytail: the limits are Anthropic's, the tightest of the providers the agents run on
const IMAGE: PromptAttachmentRule = {
	kind: 'image',
	mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
	extensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
	maxBytes: 5 * 1024 * 1024,
};
const PDF: PromptAttachmentRule = { kind: 'document', mimeTypes: ['application/pdf'], extensions: ['.pdf'], maxBytes: 32 * 1024 * 1024 };

// What a coding agent takes with its prompt: every agent takes text files and images, and the ones with the pdf feature PDFs as well.
export function harnessPromptCapabilities(id: string): AgentPromptInputCapabilities {
	const pdf = codingHarnesses().find((harness) => harness.info.id === id)?.info.features?.includes('pdf');
	const rules = pdf ? [IMAGE, PDF] : [IMAGE];
	return {
		rules,
		accept: [...AGENT_TEXT_ATTACHMENT_EXTENSIONS, ...rules.flatMap((rule) => [...rule.mimeTypes, ...rule.extensions])].join(','),
	};
}
