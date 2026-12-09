import { useEffect, useState } from 'react';
import type { ChatLink } from './links';
import { linkPreview, type LinkPreview } from './preview';

export function Source({ link, load, onOpen }: { readonly link: Extract<ChatLink, { kind: 'web' }>; readonly load: boolean; readonly onOpen: () => void }): React.JSX.Element {
	const [data, setPreview] = useState<LinkPreview>();
	const preview = load && !link.tool && link.route !== 'tor' && link.route !== 'proxy' && link.route !== 'vpn';
	useEffect(() => {
		if (!preview) return;
		let active = true;
		void linkPreview(link.url).then((result) => {
			if (active) setPreview(result);
		});
		return () => {
			active = false;
		};
	}, [link.url, preview]);
	const description = data?.description ?? link.description;
	return (
		<button type="button" title={link.url} className="flex w-full gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={onOpen}>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-xs text-muted-foreground">{link.site}</span>
				<span className="line-clamp-2 text-sm text-foreground">{data?.title ?? link.title}</span>
				{description ? <span className="line-clamp-3 text-sm text-muted-foreground">{description}</span> : null}
			</span>
		</button>
	);
}
