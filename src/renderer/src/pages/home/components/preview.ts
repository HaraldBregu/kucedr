export type LinkPreview = { title?: string; description?: string };

const previews = new Map<string, Promise<LinkPreview | undefined>>();

export function linkPreview(url: string): Promise<LinkPreview | undefined> {
	let preview = previews.get(url);
	if (!preview) {
		preview = window.app
			.unfurlUrl(url)
			.then(({ title, description }) => ({ title: title.trim() || undefined, description: description.trim() || undefined }))
			.catch(() => {
				previews.delete(url);
				return undefined;
			});
		previews.set(url, preview);
	}
	return preview;
}
