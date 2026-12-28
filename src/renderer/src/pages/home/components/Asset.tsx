import { LibraryPreview } from '@/pages/library/Preview';
import type { ChatLink } from './links';

export function Asset({ link, onOpen }: { readonly link: Extract<ChatLink, { kind: 'asset' }>; readonly onOpen: () => void }): React.JSX.Element {
	return (
		<button type="button" title={link.path} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={onOpen}>
			<LibraryPreview file={{ name: link.name, path: link.path, relativePath: link.path, size: 0, modifiedAt: '' }} compact />
			<span className="min-w-0 flex-1">
				<span className="block truncate text-xs text-muted-foreground">{link.parent}</span>
				<span className="line-clamp-2 text-sm text-foreground">{link.name}</span>
			</span>
		</button>
	);
}
