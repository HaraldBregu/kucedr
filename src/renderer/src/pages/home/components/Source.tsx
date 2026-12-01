import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import type { ChatLink } from './links';
import { linkPreview, type LinkPreview } from './preview';

export function Source({ link, onOpen }: { readonly link: ChatLink; readonly onOpen: (url: string) => void }): React.JSX.Element {
	const [preview, setPreview] = useState<LinkPreview>();
	useEffect(() => {
		let active = true;
		void linkPreview(link.url).then((data) => {
			if (active) setPreview(data);
		});
		return () => {
			active = false;
		};
	}, [link.url]);
	const description = preview?.description ?? link.description;
	return (
		<button type="button" title={link.url} className="flex w-full gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={() => onOpen(link.url)}>
			<span className="mt-0.5 flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground">
				{preview?.favicon ? <img src={preview.favicon} alt="" className="size-4 object-contain" /> : <Globe className="size-3.5" aria-hidden />}
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-xs text-muted-foreground">{link.site}</span>
				<span className="line-clamp-2 text-sm text-foreground">{preview?.title ?? link.title}</span>
				{description ? <span className="line-clamp-3 text-sm text-muted-foreground">{description}</span> : null}
			</span>
			{preview?.image ? <img src={preview.image} alt="" className="size-16 shrink-0 self-center rounded-lg border border-border object-cover" /> : null}
		</button>
	);
}
