import React from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate, useOutletContext, type To } from 'react-router-dom';
import { PageContainer } from '@/components/app/base/page';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { SettingsBreadcrumb } from './Breadcrumb';
import { SettingsSidebar } from './Sidebar';

export function Layout(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const background = useOutletContext<To>();
	const popup = React.useRef<HTMLDivElement>(null);
	return (
		<Dialog
			open
			onOpenChange={(open, details) => {
				if (open) return;
				const owner = (details.event?.target as Element | null)?.closest?.('[role="dialog"]');
				if (details.reason === 'escape-key' && owner && owner !== popup.current) return details.cancel();
				navigate(background);
			}}
		>
			<DialogContent ref={popup} className="flex h-[calc(100%-12rem)] w-[calc(100%-12rem)] max-w-5xl gap-0 overflow-hidden p-0 sm:max-w-5xl">
				<DialogTitle className="sr-only">{t('settings.title')}</DialogTitle>
				<PageContainer className="w-full flex-row bg-muted/20">
					<aside className="flex w-64 shrink-0 flex-col border-r border-sidebar-border/60 bg-sidebar px-4 pt-6 text-sidebar-foreground">
						<SettingsSidebar />
					</aside>
					<div className="flex min-w-0 flex-1 flex-col bg-background">
						<header className="flex h-14 shrink-0 items-center border-b border-sidebar-border/60 pl-8 pr-14">
							<SettingsBreadcrumb />
						</header>
						<div data-slot="settings-workspace" className="min-h-0 flex-1 overflow-y-auto">
							<div className="px-8 pb-12 pt-12">
								<Outlet />
							</div>
						</div>
					</div>
				</PageContainer>
			</DialogContent>
		</Dialog>
	);
}
