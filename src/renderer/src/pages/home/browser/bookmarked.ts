export async function bookmarked(url: string): Promise<boolean> {
	return (await window.browserPane.bookmarks()).some((place) => place.url === url);
}
