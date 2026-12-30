// What moves over each avatar picture on hover, in resources/bots/motion, by the picture's file name without the extension.
export const MOTION: Record<string, string> = Object.fromEntries(
	Object.entries(import.meta.glob<string>('@resources/bots/motion/*.svg', { eager: true, query: '?no-inline', import: 'default' })).map(([path, url]) => [
		path.slice(path.lastIndexOf('/') + 1, -4),
		url + '#play',
	]),
);
