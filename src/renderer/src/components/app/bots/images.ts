// The bot avatar pictures in resources/bots, by file name without the extension.
export const IMAGES: Record<string, string> = Object.fromEntries(
	Object.entries(import.meta.glob<string>('@resources/bots/*.png', { eager: true, import: 'default' })).map(([path, url]) => [
		path.slice(path.lastIndexOf('/') + 1, -4),
		url,
	]),
);
