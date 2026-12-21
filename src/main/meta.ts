export function metaContent(meta: Map<string, string>[], key: string): string {
	for (const tag of meta) {
		const names = [tag.get('property'), tag.get('name')].map((value) => value?.toLowerCase());
		const content = tag.get('content')?.trim();
		if (content && names.includes(key.toLowerCase())) return content;
	}
	return '';
}
