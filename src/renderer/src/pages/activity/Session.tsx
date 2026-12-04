import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CodingActivityApproval, CodingActivitySession } from '@shared/coding_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useChatSession } from '@/contexts/chat-session';
import {
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../settings/components';
import { ActivityLog } from './Log';

// One coding session: what it is doing, the requests waiting on the user, and its log.
export function ActivitySession({
	session,
	approvals,
}: {
	readonly session: CodingActivitySession;
	readonly approvals: readonly CodingActivityApproval[];
}): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { setSessionId } = useChatSession();
	const live = session.status === 'running' || session.status === 'waiting';

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={session.task}
				description={[session.harness, session.folder].filter(Boolean).join(' · ')}
				action={
					<div className="flex items-center gap-2">
						<Badge variant={session.status === 'failed' ? 'destructive' : 'outline'}>
							{t(`activity.status.${session.status}`)}
						</Badge>
						<Button
							type="button"
							variant="ghost"
							onClick={() => {
								setSessionId(session.chatId);
								navigate('/home');
								window.dispatchEvent(new Event('kucedr:show-chat'));
							}}
						>
							{t('activity.openChat')}
						</Button>
						{live ? (
							<Button type="button" variant="outline" onClick={() => void window.coder.stopActivity(session.id)}>
								{t('activity.stop')}
							</Button>
						) : null}
					</div>
				}
			/>
			{approvals.length > 0 ? (
				<SettingsSection title={t('activity.needsYou')}>
					<SettingsPanel>
						{approvals.map((approval) => (
							<SettingsRow
								key={approval.requestId}
								title={approval.summary}
								description={approval.toolName}
								actionClassName="w-auto justify-end"
								actions={
									<div className="flex gap-2">
										<Button
											type="button"
											variant="outline"
											onClick={() => void window.coder.respondActivity(approval.requestId, false)}
										>
											{t('activity.deny')}
										</Button>
										<Button type="button" onClick={() => void window.coder.respondActivity(approval.requestId, true)}>
											{t('activity.allow')}
										</Button>
									</div>
								}
							/>
						))}
					</SettingsPanel>
				</SettingsSection>
			) : null}
			{session.error ? (
				<SettingsSection title={t('activity.status.failed')}>
					<p className="text-sm text-destructive">{session.error}</p>
				</SettingsSection>
			) : null}
			<SettingsSection title={t('activity.log')}>
				<ActivityLog sessionId={session.id} version={`${session.status}:${session.lastEvent ?? ''}`} />
			</SettingsSection>
		</SettingsPageShell>
	);
}
