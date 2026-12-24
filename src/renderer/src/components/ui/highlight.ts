import { codeToHtml, getSingletonHighlighter } from 'shiki';
import {
	createJavaScriptRegexEngine,
	defaultJavaScriptRegexConstructor,
} from 'shiki/engine/javascript';

// Shiki's own engine keeps 16 to 40 MB of WebAssembly memory and takes about twice as long.
const engine = createJavaScriptRegexEngine({
	forgiving: true,
	regexConstructor: (pattern) => {
		const rule: RegExp & { rawOptions?: object } = defaultJavaScriptRegexConstructor(pattern, {
			target: 'auto',
		});
		// The engine reads \12 as \1 and a 2 and skips the rule on lines without a 2, which costs C++ a quarter of its colours: always try it.
		if (/\\[1-9]\d/.test(rule.source)) rule.rawOptions = { ...rule.rawOptions, strategy: 'all' };
		return rule;
	},
});

export async function highlight(code: string, lang: string, theme: string): Promise<string> {
	await getSingletonHighlighter({ engine, langs: [], themes: [] });
	return codeToHtml(code, { lang, theme });
}
