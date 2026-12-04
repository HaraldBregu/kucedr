import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { CodingActivity, CodingActivitySession } from '@shared/coding_types';
import { SPLIT_ITEM_ACTIVE_CLASS, SPLIT_ITEM_CLASS, usePageContext } from '@/components/app/base/page';
import { Badge } from '@/components/ui/badge';
import { SidebarMenu, SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { ActivityStatus } from './Status';

export function ActivitySidebar({
	activity,
	selected,
}: {
	readonly activity: CodingActivity;
	readonly selected?: string;
}): React.JSX.Element {
	const { t } = useTranslation();
	const { isMobile, dispatch } = usePageContext();
	const close = (): void => {
		if (isMobile) dispatch({ type: 'SIDEBAR_OPEN_MOBILE_SET', open: false });
	};
	const live = (session: CodingActivitySession): boolean =>
		session.status === 'running' || session.status === 'waiting';
	const groups = [
		{ id: 'running', title: t('activity.running'), sessions: activity.sessions.filter(live) },
		{ id: 'recent', title: t('activity.recent'), sessions: activity.sessions.filter((session) => !live(session)) },
	].filter((group) => group.sessions.length > 0);

	return (
		<div data-slot="activity-sidebar" className="flex h-full min-h-0 flex-col">
			<div className="shrink-0 px-2 pb-2">
				<Link to="/home" className={cn(SPLIT_ITEM_CLASS, 'h-8')} onClick={close}>
					<ArrowLeft className="size-4 shrink-0" strokeWidth={1.8} />
					<span>{t('activity.back')}</span>
				</Link>
			</div>
			<nav aria-label={t('activity.title')} className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-4">
				{groups.length === 0 && <p className="px-4 py-2 text-sm text-muted-foreground">{t('activity.empty')}</p>}
				{groups.map((group) => (
					<section key={group.id} className="px-2 py-1">
						<h2 className="flex h-7 items-center px-2 text-xs font-light text-sidebar-foreground/70">{group.title}</h2>
						<SidebarMenu>
							{group.sessions.map((session) => {
								const active = session.id === selected;
								const waiting = activity.approvals.filter((approval) => approval.session === session.id).length;
								return (
									<SidebarMenuItem key={session.id}>
										<Link
											to={`/activity/${encodeURIComponent(session.id)}`}
											onClick={close}
											aria-current={active ? 'page' : undefined}
											className={cn(SPLIT_ITEM_CLASS, 'h-8', active ? SPLIT_ITEM_ACTIVE_CLASS : 'text-muted-foreground')}
										>
											<ActivityStatus status={session.status} />
											<span>{session.task}</span>
											{waiting > 0 && <Badge className="ml-auto">{waiting}</Badge>}
										</Link>
									</SidebarMenuItem>
								);
							})}
						</SidebarMenu>
					</section>
				))}
			</nav>
		</div>
	);
}
