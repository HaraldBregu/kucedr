import type { Mark, Node } from '@tiptap/core';
import type { TagParseRule } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { isBareLink } from './bare';
import { exactRule } from './exact';
import { unescapeMarkdown } from './unescape';

// The extensions of the prompt: what is typed or pasted has to come out of the editor as the same text.
export const composerKit = StarterKit.extend({
	addExtensions() {
		return (this.parent?.() ?? []).map((extension) => {
			switch (extension.name) {
				case 'hardBreak':
					return (extension as Node).extend({ renderMarkdown: () => '\n' });
				case 'bold':
				case 'italic':
				case 'strike':
					return (extension as Mark).extend({
						addInputRules() {
							return (this.parent?.() ?? []).map(exactRule);
						},
					});
				case 'link':
					return (extension as Mark).extend({
						parseHTML() {
							const bare: TagParseRule = {
								tag: 'a[href]',
								skip: true,
								getAttrs: (element) => (isBareLink(element.textContent ?? '', element.getAttribute('href') ?? '') ? null : false),
							};
							return [bare, ...(this.parent?.() ?? [])];
						},
						parseMarkdown(token, helpers) {
							return isBareLink(token.text ?? '', token.href ?? '')
								? helpers.createTextNode(unescapeMarkdown(token.text ?? ''))
								: (this.parent?.(token, helpers) ?? []);
						},
					});
				default:
					return extension;
			}
		});
	},
}).configure({ link: { autolink: false, linkOnPaste: false } });
