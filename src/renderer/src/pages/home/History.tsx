import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { ChevronLeft, X } from '@kucedr/icons';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { NavigationBarContainer } from '@/components/app/navigationbar/NavigationBarContainer';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import { SettingsPageShell } from '@/pages/settings/components';

// A task or channel page: its settings in the page's own container, its session history in a resizable container of
// its own with its own navigation bar.
export function HistoryPage({
	list,
	title,
	name,
	error,
	onBack,
	closed,
	onClose,
	detail,
	children,
}: {
	readonly list: HTMLDivElement | null;
	// The settings container's navigation bar slot for its title, and that title.
	readonly title: HTMLDivElement | null;
	readonly name: string;
	readonly error: string;
	readonly onBack?: () => void;
	// The session history container is closed; onClose closes it.
	readonly closed: boolean;
	readonly onClose: () => void;
	readonly detail: ReactNode;
	readonly children: ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<>
			{title && createPortal(<span className="min-w-0 truncate font-medium">{name}</span>, title)}
			{list &&
				createPortal(
					<SettingsPageShell className="max-w-none p-6 sm:p-6">
						{error && (
							<p role="alert" className="px-3 text-xs text-destructive">
								{error}
							</p>
						)}
						{detail}
					</SettingsPageShell>,
					list
				)}
			{!closed && (
				<>
					<ResizableHandle aria-label={t('navigationBar.historyResize')} />
					<ResizablePanel
						id="home-history"
						defaultSize={Number(localStorage.getItem('history-panel-width')) || '35%'}
						minSize={320}
						onResize={(size) => localStorage.setItem('history-panel-width', String(Math.round(size.inPixels)))}
						className="min-w-0"
					>
						<section id="history-panel" aria-label={t('settings.cron.history.title')} className="relative flex h-full flex-col bg-background text-foreground">
							<NavigationBarContainer className="gap-1 px-2.5">
								{onBack && (
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										aria-label={t('start.back')}
										style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
										onClick={onBack}
									>
										<ChevronLeft />
									</Button>
								)}
								<span className="min-w-0 flex-1 truncate px-1.5 text-sm font-medium">{t('settings.cron.history.title')}</span>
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
							<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4">{children}</div>
						</section>
					</ResizablePanel>
				</>
			)}
		</>
	);
}
