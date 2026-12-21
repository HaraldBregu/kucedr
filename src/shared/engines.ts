export const SEARCH_ENGINES: readonly { readonly name: string; readonly url: string }[] = [
	{ name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
	{ name: 'Google', url: 'https://www.google.com/search?q=%s' },
	{ name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
	{ name: 'Brave', url: 'https://search.brave.com/search?q=%s' },
	{ name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
	{ name: 'Qwant', url: 'https://www.qwant.com/?q=%s' },
	{ name: 'Startpage', url: 'https://www.startpage.com/sp/search?query=%s' },
];
