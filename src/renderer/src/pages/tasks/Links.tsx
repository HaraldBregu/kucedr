import { useState, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import type { ChatLink } from '@/pages/home/components/links';
import { ChatLinks } from '@/pages/home/panel/Links';

// The details of an open task session, in a resizable container of its own as the chat sidebar is: the workspace items
// and links it names, each opened with a click.
export function TaskLinks({ links, onOpen }: { readonly links: readonly ChatLink[]; readonly onOpen: (link: ChatLink) => void }): ReactElement {
	const { t } = useTranslation();
	const [previews, setPreviews] = useState(false);
	return (
		<>
			<ResizableHandle aria-label={t('chat.panel.detailsResize', 'Resize details')} />
			<ResizablePanel id="home-task-links" defaultSize={384} minSize={240} maxSize={640} groupResizeBehavior="preserve-pixel-size" className="min-w-0">
				<aside id="task-links" aria-label={t('chat.panel.details', 'Details')} className="relative flex h-full flex-col bg-sidebar text-sidebar-foreground">
					<div className="flex h-12 shrink-0 items-center gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
						<span className="min-w-0 truncate px-1.5 text-xs font-medium">{t('chat.panel.details', 'Details')}</span>
					</div>
					<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0">
						<ChatLinks links={links} previews={previews} busy={false} onPreviews={() => setPreviews(true)} onOpen={onOpen} />
					</div>
				</aside>
			</ResizablePanel>
		</>
	);
}
