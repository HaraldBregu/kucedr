import { useState, type CSSProperties, type ReactElement } from 'react';
import { X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { NavigationBarContainer } from '@/components/app/navigationbar/NavigationBarContainer';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import type { ChatLink } from '@/pages/home/components/links';
import { ChatLinks } from '@/pages/home/panel/Links';

// The details of an open task session, in a resizable container of its own that looks as the session's does: the workspace items
// and links it names, each opened with a click.
export function TaskLinks({
	links,
	onOpen,
	onClose,
}: {
	readonly links: readonly ChatLink[];
	readonly onOpen: (link: ChatLink) => void;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [previews, setPreviews] = useState(false);
	return (
		<>
			<ResizableHandle aria-label={t('chat.panel.detailsResize', 'Resize details')} />
			<ResizablePanel id="home-task-links" defaultSize={384} minSize={240} maxSize={640} groupResizeBehavior="preserve-pixel-size" className="min-w-0">
				<aside id="task-links" aria-label={t('chat.panel.details', 'Details')} className="relative flex h-full flex-col bg-background text-foreground">
					<NavigationBarContainer className="gap-1 px-2.5">
						<span className="min-w-0 flex-1 truncate px-1.5 text-sm font-medium">{t('chat.panel.details', 'Details')}</span>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label={t('common.close', 'Close')}
							title={t('common.close', 'Close')}
							className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
							style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
							onClick={onClose}
						>
							<X className="size-4" />
						</Button>
					</NavigationBarContainer>
					<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0">
						<ChatLinks links={links} previews={previews} busy={false} onPreviews={() => setPreviews(true)} onOpen={onOpen} />
					</div>
				</aside>
			</ResizablePanel>
		</>
	);
}
