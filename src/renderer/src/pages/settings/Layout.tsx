import React from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate, useOutletContext, type Location } from 'react-router-dom';
import { botPathSession } from '@/chat/path';
import { placeOf } from '@/chat/place';
import { PageContainer } from '@/components/app/base/page';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useChatSession } from '@/contexts/chat-session';
import { useShells } from '@/pages/home/terminal/context';
import { SettingsBreadcrumb } from './Breadcrumb';
import { SettingsSidebar } from './Sidebar';

export function Layout(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const background = useOutletContext<Location | string>();
	const { open: terminal } = useShells();
	const { sessionId } = useChatSession();
	const popup = React.useRef<HTMLDivElement>(null);
	return (
		<Dialog
			open
			onOpenChange={(open, details) => {
				if (open) return;
				const owner = (details.event?.target as Element | null)?.closest?.('[role="dialog"]');
				if (details.reason === 'escape-key' && owner && owner !== popup.current) return details.cancel();
				const { pathname, place } = typeof background === 'string' ? { pathname: background } : { ...background, place: placeOf(background) };
				// The bot chat behind may have been left meanwhile, as one archived once it had answered; its address would open it again.
				const left = (botPathSession(pathname) ?? sessionId) !== sessionId;
				navigate(left ? '/home' : background, { state: { terminal, place } });
			}}
		>
			<DialogContent ref={popup} className="flex h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-6xl gap-0 overflow-hidden p-0 sm:h-[calc(100%-6rem)] sm:w-[calc(100%-6rem)] sm:max-w-6xl">
				<DialogTitle className="sr-only">{t('settings.title')}</DialogTitle>
				<PageContainer className="w-full flex-row bg-muted/20">
					<aside className="flex w-64 shrink-0 flex-col border-r border-sidebar-border/60 bg-sidebar pt-3 text-sidebar-foreground">
						<SettingsSidebar />
					</aside>
					<div className="flex min-w-0 flex-1 flex-col bg-background">
						<header className="flex h-12 shrink-0 items-center border-b border-sidebar-border/60 pl-4 pr-12">
							<SettingsBreadcrumb />
						</header>
						<div data-slot="settings-workspace" className="min-h-0 flex-1 overflow-y-auto">
							<div className="pb-6 pt-6">
								<Outlet />
							</div>
						</div>
					</div>
				</PageContainer>
			</DialogContent>
		</Dialog>
	);
}
