import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { X } from '@kucedr/icons';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { NavigationBarContainer } from '@/components/app/navigationbar/NavigationBarContainer';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import { SettingsPageShell } from '@/pages/settings/components';

// A task or channel page: its settings in the page's own container and, with panel, a resizable container of its own on
// the right with its own navigation bar, such as the session open.
export function HistoryPage({
	list,
	title,
	name,
	error,
	detail,
	panel,
}: {
	readonly list: HTMLDivElement | null;
	// The settings container's navigation bar slot for its title, and that title.
	readonly title: HTMLDivElement | null;
	readonly name: string;
	readonly error: string;
	readonly detail: ReactNode;
	readonly panel?: { readonly title: string; readonly onClose?: () => void; readonly children: ReactNode };
}): ReactElement {
	const { t } = useTranslation();
	return (
		<>
			{title && createPortal(<span className="min-w-0 truncate font-medium">{name}</span>, title)}
			{list &&
				createPortal(
					<SettingsPageShell className="max-w-none p-6 sm:p-6 [&_[data-slot=bot-row]]:rounded-lg">
						{error && (
							<p role="alert" className="px-3 text-xs text-destructive">
								{error}
							</p>
						)}
						{detail}
					</SettingsPageShell>,
					list
				)}
			{panel && (
				<>
					<ResizableHandle aria-label={t('navigationBar.historyResize')} />
					<ResizablePanel
						id="home-history"
						defaultSize={Number(localStorage.getItem('history-panel-width')) || '35%'}
						minSize={240}
						groupResizeBehavior="preserve-pixel-size"
						onResize={(size) => localStorage.setItem('history-panel-width', String(Math.round(size.inPixels)))}
						className="min-w-0"
					>
						<section id="history-panel" aria-label={panel.title} className="relative flex h-full flex-col bg-background text-foreground">
							<NavigationBarContainer className="gap-1 px-2.5">
								<span className="min-w-0 flex-1 truncate px-1.5 text-sm font-medium">{panel.title}</span>
								{panel.onClose && (
									<Button
										type="button"
										variant="ghost"
										size="icon"
										aria-label={t('common.close', 'Close')}
										title={t('common.close', 'Close')}
										className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
										style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
										onClick={panel.onClose}
									>
										<X className="size-4" />
									</Button>
								)}
							</NavigationBarContainer>
							<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4">{panel.children}</div>
						</section>
					</ResizablePanel>
				</>
			)}
		</>
	);
}
