import type { AgentToolPart } from '../context';

type GeneratedMedia = { kind: 'image' | 'audio' | 'video'; paths: string[] };

export function generatedMedia(tools: readonly AgentToolPart[]): GeneratedMedia[] {
	const media: GeneratedMedia[] = [];
	const seen = new Set<string>();
	for (const tool of tools) {
		if (tool.state !== 'output-available') continue;
		let output = tool.output;
		if (typeof output === 'string') {
			try {
				output = JSON.parse(output);
			} catch {
				continue;
			}
		}
		const record = output as { images?: unknown; path?: unknown; status?: unknown } | null;
		// A bot's tools do one thing each, so their name holds the source or the kind.
		const recorder =
			tool.type === 'application' && String((tool.input as { action?: unknown } | null | undefined)?.action).startsWith('record_')
				? (tool.input as { source?: unknown } | null | undefined)?.source
				: tool.type.startsWith('record_')
					? tool.type.slice('record_'.length)
					: undefined;
		let kind: GeneratedMedia['kind'];
		const generated =
			tool.type === 'media'
				? (tool.input as { kind?: unknown } | null | undefined)?.kind
				: tool.type.startsWith('create_')
					? tool.type.slice('create_'.length)
					: undefined;
		if (generated === 'image') kind = 'image';
		else if (generated === 'video') kind = 'video';
		else if (generated === 'sound') kind = 'audio';
		else if (
			tool.type === 'use_web_browser' &&
			(tool.input as { action?: unknown } | undefined)?.action === 'screenshot'
		)
			kind = 'image';
		else if (recorder && record?.status === 'completed') {
			kind = recorder === 'microphone' ? 'audio' : 'video';
		} else continue;
		const images = Array.isArray(record?.images)
			? record.images
					.map((image) => (image as { path?: unknown } | null)?.path)
					.filter((value): value is string => typeof value === 'string' && value.length > 0)
			: [];
		const paths = (
			images.length > 0
				? images
				: typeof record?.path === 'string' && record.path.length > 0
					? [record.path]
					: []
		).filter((file) => {
			if (seen.has(file)) return false;
			seen.add(file);
			return true;
		});
		if (paths.length > 0) media.push({ kind, paths });
	}
	return media;
}
