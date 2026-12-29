import { useEffect, useState } from 'react';
import { Globe } from '@kucedr/icons';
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
		<button type="button" title={link.url} className="flex w-full gap-2.5 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={onOpen}>
			<Globe className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
			<span className="min-w-0 flex-1">
				<span className="line-clamp-2 text-sm text-foreground">{data?.title ?? link.title}</span>
				<span className="block truncate text-xs text-muted-foreground">{link.site}</span>
				{description ? <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{description}</span> : null}
			</span>
		</button>
	);
}
