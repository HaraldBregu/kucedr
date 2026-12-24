const OWNERS = ['id', 'workspace', 'workspaceId', 'bot'];

export function without(name: string, content: Buffer, ids: readonly string[]): Buffer | undefined {
	const text = content.toString('utf8');
	const named = (value: string): boolean => ids.some((id) => value.includes(id));
	if (!named(text)) return content;
	if (name.endsWith('.jsonl')) return Buffer.from(text.split('\n').filter((line) => !named(line)).join('\n'));
	try {
		const kept: unknown = JSON.parse(text, (_key, value: unknown) => {
			if (Array.isArray(value))
				return value.filter((entry) => !OWNERS.some((owner) => ids.includes(entry?.[owner])));
			if (value && typeof value === 'object')
				return Object.fromEntries(Object.entries(value).filter(([key]) => !ids.includes(key)));
			return value;
		});
		return Buffer.from(JSON.stringify(kept, null, '\t'));
	} catch {
		return undefined;
	}
}
