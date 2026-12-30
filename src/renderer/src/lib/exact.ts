import { InputRule } from '@tiptap/core';

// A typed style is written back with stars and without inner spaces, so "__init__" and "2 * 3 * 4" have to stay text.
export function exactRule(rule: InputRule): InputRule {
	return new InputRule({
		find: (text) => {
			const match = (rule.find as RegExp).exec(text);
			if (!match) return null;
			const inner = match[match.length - 1];
			return inner === inner.trim() && !match[0].trimStart().startsWith('_')
				? { index: match.index, text: match[0], replaceWith: inner }
				: null;
		},
		handler: rule.handler,
	});
}
