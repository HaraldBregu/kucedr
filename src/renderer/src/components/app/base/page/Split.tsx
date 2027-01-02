import React, { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavigationBar } from '@/components/app/navigationbar/NavigationBar';
import { Toggle } from './Toggle';
import { cn } from '@/lib/utils';
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from '@/components/ui/sheet';
import { SIDEBAR_WIDTH_ICON, SidebarRail } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { usePageContext } from './hooks/use-page-context';
import { MAX_SIDEBAR_WIDTH } from './context/state';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { IS_MAC } from '@/lib/platform';

interface SplitProps extends Omit<React.ComponentProps<'div'>, 'children'> {
	readonly children: ReactNode;
	readonly sidebar: ReactNode;
	readonly sidebarLabel?: string;
	readonly navigationContent?: ReactNode;
	readonly navigationTitle?: string;
	readonly navigationPage?: ReactNode;
	readonly navigationActions?: ReactNode;
	readonly navigationEnd?: ReactNode;
	readonly overlayNavigation?: boolean;
	readonly navigationClassName?: string;
}

export function Split({
	children,
	sidebar,
	sidebarLabel,
	navigationContent,
	navigationTitle,
	navigationPage,
	navigationActions,
	navigationEnd,
	overlayNavigation = false,
	navigationClassName,
	className,
	style,
	...props
}: SplitProps): React.JSX.Element {
	const { t } = useTranslation();
	const { state, dispatch, isMobile, sidebarWidth, minSidebarWidth, setSidebarWidth } =
		usePageContext();
	const { isFullScreen } = useWindowState();
	const [resizing, setResizing] = useState(false);
	const label = sidebarLabel ?? t('navigationBar.navigation', 'Navigation');
	const header = (
		<header data-slot="sidebar-header" className={cn('flex h-12 shrink-0 items-center gap-2 pr-3', IS_MAC && !isFullScreen ? 'pl-20' : 'pl-3')} style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
			{(isMobile || state.sidebarOpen) && <Toggle showTitle />}
		</header>
	);

	return (
		<div
			data-slot="split-pane"
			className={cn('flex h-full min-h-0 w-full overflow-hidden', className)}
			style={
				{
					...style,
					'--split-pane-sidebar-width': `${sidebarWidth}px`,
					'--sidebar-width-icon': SIDEBAR_WIDTH_ICON,
				} as React.CSSProperties
			}
			{...props}
		>
			<button
				type="button"
				className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:left-1/2 focus:top-2 focus:-translate-x-1/2 focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => document.getElementById('split-pane-main')?.focus()}
			>
				{t('navigationBar.skipToContent', 'Skip to content')}
			</button>
			{isMobile ? (
				<Sheet
					open={state.sidebarOpenMobile}
					onOpenChange={(open) => dispatch({ type: 'SIDEBAR_OPEN_MOBILE_SET', open })}
				>
					<SheetContent
						side="left"
						className="gap-0 bg-background p-0 text-sidebar-foreground"
						style={{ width: 'min(18rem, calc(100vw - 3rem))', maxWidth: 'none' }}
						showCloseButton={false}
					>
						<SheetHeader className="sr-only">
							<SheetTitle>{label}</SheetTitle>
							<SheetDescription>{label}</SheetDescription>
						</SheetHeader>
						<aside
							id="split-pane-sidebar"
							data-slot="split-pane-sidebar"
							aria-label={label}
							className="flex h-full min-h-0 flex-col"
						>
							{header}
							<div className="min-h-0 flex-1">{sidebar}</div>
						</aside>
					</SheetContent>
				</Sheet>
			) : (
				<>
					<aside
						id="split-pane-sidebar"
						data-slot="split-pane-sidebar"
						data-state={state.sidebarOpen ? 'expanded' : 'collapsed'}
						data-collapsible={state.sidebarOpen ? '' : 'icon'}
						data-variant="sidebar"
						data-side="left"
						aria-label={label}
						className={cn(
							'group peer relative z-30 flex w-(--split-pane-sidebar-width) shrink-0 flex-col border-r border-sidebar-border/60 bg-sidebar text-sidebar-foreground data-[collapsible=icon]:w-(--sidebar-width-icon) data-[collapsible=icon]:border-transparent data-[collapsible=icon]:bg-background',
							!resizing && 'transition-[width] duration-200 ease-linear motion-reduce:transition-none'
						)}
					>
						<TooltipProvider>
							<div className="flex h-full min-h-0 w-full flex-col overflow-clip">
								{header}
								<div className="min-h-0 flex-1">{sidebar}</div>
							</div>
						</TooltipProvider>
						{!state.sidebarOpen && <SidebarRail className="hover:after:bg-transparent" />}
						{state.sidebarOpen && <button
							type="button"
							data-slot="split-pane-resizer"
							role="separator"
							aria-label={t('navigationBar.resizeSidebar', 'Resize sidebar')}
							aria-orientation="vertical"
							aria-valuemin={minSidebarWidth}
							aria-valuemax={MAX_SIDEBAR_WIDTH}
							aria-valuenow={sidebarWidth}
							tabIndex={0}
							title={t('navigationBar.resizeSidebar', 'Resize sidebar')}
							className="absolute inset-y-0 -right-1.5 z-20 w-3 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 hover:after:bg-sidebar-border focus-visible:after:bg-ring"
							onKeyDown={(event) => {
								if (event.key === 'ArrowLeft') {
									event.preventDefault();
									setSidebarWidth(sidebarWidth - 8);
								}
								if (event.key === 'ArrowRight') {
									event.preventDefault();
									setSidebarWidth(sidebarWidth + 8);
								}
								if (event.key === 'Home') {
									event.preventDefault();
									setSidebarWidth(minSidebarWidth);
								}
								if (event.key === 'End') {
									event.preventDefault();
									setSidebarWidth(MAX_SIDEBAR_WIDTH);
								}
							}}
							onPointerDown={(event) => {
								if (event.button !== 0) return;
								event.preventDefault();
								const startX = event.clientX;
								const startWidth = sidebarWidth;
								const previousCursor = document.body.style.cursor;
								const previousUserSelect = document.body.style.userSelect;
								document.body.style.cursor = 'col-resize';
								document.body.style.userSelect = 'none';
								setResizing(true);

								const handlePointerMove = (moveEvent: PointerEvent): void => {
									setSidebarWidth(startWidth + moveEvent.clientX - startX);
								};
								const stopResizing = (): void => {
									window.removeEventListener('pointermove', handlePointerMove);
									window.removeEventListener('pointerup', stopResizing);
									window.removeEventListener('pointercancel', stopResizing);
									document.body.style.cursor = previousCursor;
									document.body.style.userSelect = previousUserSelect;
									setResizing(false);
								};

								window.addEventListener('pointermove', handlePointerMove);
								window.addEventListener('pointerup', stopResizing);
								window.addEventListener('pointercancel', stopResizing);
							}}
						/>}
					</aside>
				</>
			)}
			<main
				data-slot="split-pane-content"
				className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background"
			>
				<NavigationBar className={cn(overlayNavigation && 'absolute inset-x-0 top-0 bg-background border-b border-sidebar-border/60', navigationClassName)} showWorkspace title={navigationTitle} page={navigationPage} contextContent={navigationContent} rightContent={navigationActions} endContent={navigationEnd} startContent={(isMobile || !state.sidebarOpen) ? <Toggle middleContent={isMobile && !state.sidebarOpenMobile ? <WorkspaceSwitcher /> : undefined} /> : undefined} />
				<div id="split-pane-main" tabIndex={-1} className="relative flex min-h-0 flex-1 flex-col overflow-hidden outline-none">{children}</div>
			</main>
		</div>
	);
}
