import React from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageContainer, Split } from '@/components/app/base/page';
import { useActivity } from '@/hooks/activity';
import { SettingsEmptyState, SettingsPageShell } from '../settings/components';
import { ActivitySession } from './Session';
import { ActivitySidebar } from './Sidebar';

export default function ActivityPage(): React.JSX.Element {
	const { t } = useTranslation();
	const activity = useActivity();
	const { sessionId } = useParams<{ sessionId: string }>();
	const live = activity.sessions.find((session) => session.status === 'running' || session.status === 'waiting');
	const session =
		activity.sessions.find((item) => item.id === sessionId) ?? (sessionId ? undefined : (live ?? activity.sessions[0]));

	return (
		<PageContainer className="bg-muted/20">
			<Split
				overlayNavigation
				sidebarLabel={t('activity.title')}
				sidebar={<ActivitySidebar activity={activity} selected={session?.id} />}
			>
				<div data-slot="activity-content" className="min-h-0 flex-1 overflow-y-auto">
					<div className="pb-6 pt-12">
						{session ? (
							<ActivitySession
								session={session}
								approvals={activity.approvals.filter((approval) => approval.session === session.id)}
							/>
						) : (
							<SettingsPageShell>
								<SettingsEmptyState title={t('activity.empty')} />
							</SettingsPageShell>
						)}
					</div>
				</div>
			</Split>
		</PageContainer>
	);
}
