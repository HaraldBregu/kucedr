import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useChatSession } from '@/contexts/chat-session';
import { useActivity } from '@/hooks/activity';
import type { CodingActivitySession } from '@shared/coding_types';
import {
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../settings/components';
import { ActivityLog } from './Log';

export default function ActivityPage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { setSessionId } = useChatSession();
	const { sessions, approvals } = useActivity();
	const [log, setLog] = useState<string>();
	const running = sessions.filter((session) => session.status === 'running' || session.status === 'waiting');
	const recent = sessions.filter((session) => !running.includes(session));
	const openChat = (session: CodingActivitySession): void => {
		setSessionId(session.chatId);
		navigate('/home');
		window.dispatchEvent(new Event('kucedr:show-chat'));
	};
	const row = (session: CodingActivitySession, live: boolean): React.JSX.Element => (
		<SettingsRow
			key={session.id}
			title={
				<span className="flex min-w-0 items-center gap-2">
					<span className="truncate">{session.task}</span>
					<Badge variant={session.status === 'failed' ? 'destructive' : 'outline'}>
						{t(`activity.status.${session.status}`)}
					</Badge>
				</span>
			}
			description={[session.harness, session.folder, session.error ?? session.lastEvent]
				.filter(Boolean)
				.join(' · ')}
			actionClassName="w-auto justify-end"
			actions={
				<div className="flex gap-2">
					<Button type="button" variant="ghost" onClick={() => setLog(session.id)}>
						{t('activity.log')}
					</Button>
					<Button type="button" variant="ghost" onClick={() => openChat(session)}>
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
	);

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('activity.title')} description={t('activity.description')} />
			{approvals.length > 0 ? (
				<SettingsSection title={t('activity.needsYou')}>
					<SettingsPanel>
						{approvals.map((approval) => (
							<SettingsRow
								key={approval.requestId}
								title={approval.summary}
								description={[approval.harness, approval.toolName, approval.folder].join(' · ')}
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
										<Button
											type="button"
											onClick={() => void window.coder.respondActivity(approval.requestId, true)}
										>
											{t('activity.allow')}
										</Button>
									</div>
								}
							/>
						))}
					</SettingsPanel>
				</SettingsSection>
			) : null}
			<SettingsSection title={t('activity.running')}>
				<SettingsPanel>
					{running.length ? (
						running.map((session) => row(session, true))
					) : (
						<SettingsRow title={t('activity.nothingRunning')} />
					)}
				</SettingsPanel>
			</SettingsSection>
			{recent.length > 0 ? (
				<SettingsSection title={t('activity.recent')}>
					<SettingsPanel>{recent.map((session) => row(session, false))}</SettingsPanel>
				</SettingsSection>
			) : null}
			{log ? <ActivityLog sessionId={log} onClose={() => setLog(undefined)} /> : null}
		</SettingsPageShell>
	);
}
