import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Collapse } from '@/components/app/Collapse';
import { Resize } from '@/components/app/Resize';
import { Button } from '@/components/ui/button';
import { Item, ItemTitle } from '@/components/ui/item';
import type { useWidth } from '@/hooks/width';
import { SettingsPageShell } from '@/pages/settings/components';

// The page of one background task or channel: what it is on the left, the sessions it made on the right.
export function HistoryPage({
	list,
	title,
	actions,
	width,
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
	readonly width: ReturnType<typeof useWidth>;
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
				<aside
					id="history-panel"
					aria-label={t('settings.cron.history.title')}
					className="relative flex min-w-80 grow-[999] basis-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground"
				>
					<Resize label={t('navigationBar.historyResize')} {...width} resize={(next) => width.resize(2 * width.width - next)} />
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
			)}
		</>
	);
}
