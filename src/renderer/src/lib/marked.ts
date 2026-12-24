import { MarkdownManager } from '@tiptap/markdown';

const { instance } = new MarkdownManager({ extensions: [] });
const registered = new Set<string>();

const use: typeof instance.use = (...packs) => {
	for (const pack of packs) {
		const extensions = pack.extensions?.filter(({ name }) => !registered.has(name));
		extensions?.forEach(({ name }) => registered.add(name));
		instance.use({ ...pack, extensions });
	}
	return instance;
};

export const editorMarked: typeof instance = Object.create(instance, { use: { value: use } });
