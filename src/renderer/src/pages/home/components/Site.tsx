import { useEffect, useState, type ReactElement } from 'react';
import { Globe } from '@kucedr/icons';
import { openWebLink } from '@/lib/weblink';
import type { WebLink } from './links';
import { linkPreview, type LinkPreview } from './preview';

// A website as a card in a reply; a click opens it in the app's browser. preview: the address to load its title, text and picture from.
// pictureOnly: that address is another page of the site, so the title and text stay those of the reply.
export function Site({ link, preview, pictureOnly }: { readonly link: WebLink; readonly preview?: string; readonly pictureOnly: boolean }): ReactElement {
	const [data, setData] = useState<LinkPreview>();
	const [image, setImage] = useState<string>();
	useEffect(() => {
		if (!preview) return;
		let active = true;
		void linkPreview(preview).then(async (result) => {
			if (!active) return;
			setData(result);
			const picture = result?.image && (await window.app.remoteImage(result.image).catch(() => undefined));
			if (active && picture) setImage(picture);
		});
		return () => {
			active = false;
		};
	}, [preview]);
	const text = pictureOnly ? undefined : data;
	// The reply's line begins with the link's own words, which are the title here.
	const line = link.description?.startsWith(link.title) ? link.description.slice(link.title.length).replace(/^[\s:,.\-–—]+/, '') : link.description;
	const description = text?.description ?? line;
	return (
		<button
			type="button"
			title={link.url}
			className="flex size-full min-w-0 flex-col overflow-hidden rounded-xl bg-card text-left text-sm text-card-foreground ring-1 ring-foreground/10 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
			onClick={() => openWebLink(link.url)}
		>
			<span className="flex aspect-[1.91] w-full shrink-0 items-center justify-center overflow-hidden bg-muted">
				{image ? (
					<img src={image} alt="" aria-hidden="true" className="size-full object-cover" onError={() => setImage(undefined)} />
				) : (
					<Globe className="size-6 text-muted-foreground" aria-hidden="true" />
				)}
			</span>
			<span className="grid w-full min-w-0 gap-0.5 p-3">
				<span className="truncate text-xs text-muted-foreground">{link.site}</span>
				<span className="line-clamp-2 font-medium wrap-anywhere">{text?.title ?? link.title}</span>
				{description && <span className="line-clamp-2 text-xs leading-5 text-muted-foreground wrap-anywhere">{description}</span>}
			</span>
		</button>
	);
}
