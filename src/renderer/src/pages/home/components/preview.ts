export type LinkPreview = { title?: string; description?: string; image?: string };

const previews = new Map<string, Promise<LinkPreview | undefined>>();

export function linkPreview(url: string): Promise<LinkPreview | undefined> {
	let preview = previews.get(url);
	if (!preview) {
		preview = window.app
			.unfurlUrl(url)
			.then(({ title, description, image }) => ({ title: title.trim() || undefined, description: description.trim() || undefined, image: image || undefined }))
			.catch(() => {
				previews.delete(url);
				return undefined;
			});
		previews.set(url, preview);
	}
	return preview;
}
