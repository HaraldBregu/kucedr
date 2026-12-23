import { useTranslation } from 'react-i18next';
import type { ChatLink } from './links';

export function Entry({ link, onOpen }: { readonly link: Extract<ChatLink, { kind: 'file' | 'folder' }>; readonly onOpen: () => void }): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<button type="button" title={link.path} className="flex w-full gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={onOpen}>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-xs text-muted-foreground">{link.parent ? `${t('bots.workspace', 'Workspace')} / ${link.parent}` : t('bots.workspace', 'Workspace')}</span>
				<span className="line-clamp-2 text-sm text-foreground">{link.name}</span>
			</span>
		</button>
	);
}
