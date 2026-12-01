export type LinkPreview = { title?: string; description?: string; image?: string; favicon?: string };

const previews = new Map<string, Promise<LinkPreview | undefined>>();

const picture = (url: string): Promise<string | undefined> =>
	url ? window.app.remoteImage(url).catch(() => undefined) : Promise.resolve(undefined);

export function linkPreview(url: string): Promise<LinkPreview | undefined> {
	let preview = previews.get(url);
	if (!preview) {
		preview = window.app
			.unfurlUrl(url)
			.then(async ({ title, description, image, favicon }) => {
				const [imageData, faviconData] = await Promise.all([picture(image), picture(favicon)]);
				return { title: title.trim() || undefined, description: description.trim() || undefined, image: imageData, favicon: faviconData };
			})
			.catch(() => {
				previews.delete(url);
				return undefined;
			});
		previews.set(url, preview);
	}
	return preview;
}
