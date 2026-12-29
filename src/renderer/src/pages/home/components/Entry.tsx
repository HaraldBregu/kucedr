import { createElement } from 'react';
import { Folder } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { fileIcon } from '@/pages/workspace/icon';
import type { ChatLink } from './links';

export function Entry({ link, onOpen }: { readonly link: Extract<ChatLink, { kind: 'file' | 'folder' }>; readonly onOpen: () => void }): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<button type="button" title={link.path} className="flex w-full gap-2.5 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={onOpen}>
			{createElement(link.kind === 'folder' ? Folder : fileIcon(link.path), { className: 'mt-0.5 size-4 shrink-0 text-muted-foreground', strokeWidth: 1.8, 'aria-hidden': true })}
			<span className="min-w-0 flex-1">
				<span className="block truncate text-sm text-foreground">{link.name}</span>
				<span className="block truncate text-xs text-muted-foreground">{link.parent ? `${t('bots.workspace', 'Workspace')} / ${link.parent}` : t('bots.workspace', 'Workspace')}</span>
			</span>
		</button>
	);
}
