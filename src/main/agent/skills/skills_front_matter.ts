import matter from 'gray-matter';

const refuse = (): never => {
	throw new Error('Front matter must be YAML.');
};

// gray-matter evaluates `---js` front matter with eval, so a skill file could run code in main.
export function frontMatter(source: string): Record<string, unknown> {
	return matter(source, { engines: { js: refuse, javascript: refuse } }).data as Record<string, unknown>;
}
