import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { ChevronLeft } from '@kucedr/icons';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Collapse } from '@/components/app/Collapse';
import { Button } from '@/components/ui/button';
import { Item, ItemTitle } from '@/components/ui/item';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import { SettingsPageShell } from '@/pages/settings/components';

export function HistoryPage({
	list,
	title,
	actions,
	root,
	name,
	error,
	onBack,
	detail,
	children,
}: {
	readonly list: HTMLDivElement | null;
	// Navigation bar slots: the title on the left, the buttons on the right.
	readonly title: HTMLDivElement | null;
	readonly actions: HTMLDivElement | null;
	readonly root: string;
	readonly name: string;
	readonly error: string;
	readonly onBack?: () => void;
	readonly detail: ReactNode;
	readonly children: ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	const [hidden, setHidden] = useState(() => localStorage.getItem('tasks-panel-hidden') === '1');
	const show = (next: boolean): void => {
		setHidden(!next);
		localStorage.setItem('tasks-panel-hidden', next ? '0' : '1');
	};
	const collapse = <Collapse label={t('navigationBar.historyToggle')} controls="history-panel" hidden={hidden} onToggle={() => show(hidden)} />;

	return (
		<>
			{title &&
				createPortal(
					<>
						<Item variant="ghost" className="w-auto shrink-0 rounded-md p-0 text-muted-foreground">
							<ItemTitle className="text-sm text-inherit">{root}</ItemTitle>
						</Item>
						<span aria-hidden="true" className="text-muted-foreground/50">
							/
						</span>
						<Item variant="ghost" className="w-auto min-w-0 flex-nowrap p-0">
							<ItemTitle className="block min-w-0 shrink truncate text-sm">{name}</ItemTitle>
						</Item>
					</>,
					title
				)}
			{actions && hidden && createPortal(collapse, actions)}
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
			{!hidden && (
				<>
				<ResizableHandle aria-label={t('navigationBar.historyResize')} />
				<ResizablePanel
					id="home-history"
					defaultSize={Number(localStorage.getItem('history-panel-width')) || '35%'}
					minSize={320}
					onResize={(size) => localStorage.setItem('history-panel-width', String(Math.round(size.inPixels)))}
					className="min-w-0"
				>
				<aside
					id="history-panel"
					aria-label={t('settings.cron.history.title')}
					className="relative flex h-full flex-col bg-background text-foreground"
				>
					<div className="flex h-12 shrink-0 items-center gap-1 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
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
						<span className="min-w-0 flex-1 truncate px-1.5 text-xs font-medium text-foreground">{t('settings.cron.history.title')}</span>
						{collapse}
					</div>
					<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4">{children}</div>
				</aside>
				</ResizablePanel>
				</>
			)}
		</>
	);
}
