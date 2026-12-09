import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MessagingStatus } from '@shared/messaging';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';

export default function MessagingSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [status, setStatus] = useState<MessagingStatus | null>(null);
	const enabled = status?.enabled && status.available;
	useEffect(() => {
		void window.app.messagingStatus().then(setStatus);
	}, []);
	useEffect(() => {
		if (enabled) void window.app.messagingSync().then(setStatus);
	}, [enabled]);

	const pending = status?.contacts.filter((contact) => contact.state === 'pending') ?? [];
	const accepted = new Set(
		status?.contacts.filter((contact) => contact.state === 'accepted').map((contact) => contact.handle)
	);

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.messaging.title')} description={t('settings.messaging.description')} />
			{status ? (
				<SettingsPanel>
					<SettingsRow
						title={t('settings.messaging.enable')}
						description={t(status.available ? 'settings.messaging.enableDescription' : 'settings.messaging.signedOut')}
						actionClassName="w-auto justify-end"
						actions={
							<Switch
								checked={status.enabled}
								disabled={!status.available}
								aria-label={t('settings.messaging.enable')}
								onCheckedChange={(checked) => void window.app.messagingSet(checked).then(setStatus)}
							/>
						}
					/>
				</SettingsPanel>
			) : null}
			{status && enabled ? (
				<>
					<SettingsNotice>{t('settings.messaging.untrusted')}</SettingsNotice>
					{status.handle ? (
						<SettingsPanel>
							<SettingsRow
								title={t('settings.messaging.handle')}
								description={t('settings.messaging.handleDescription', { handle: status.handle })}
							/>
						</SettingsPanel>
					) : null}
					{pending.length > 0 ? (
						<SettingsSection title={t('settings.messaging.requests')} description={t('settings.messaging.requestsDescription')}>
							<SettingsPanel>
								{pending.map((contact) => {
									const first = status.inbox.find((message) => message.from === contact.handle);
									return (
										<SettingsRow
											key={contact.handle}
											title={contact.handle}
											description={first ? <blockquote className="whitespace-pre-wrap border-l-2 pl-3">{first.body}</blockquote> : undefined}
											actionClassName="w-auto justify-end"
											actions={
												<>
													<Button
														type="button"
														variant="outline"
														onClick={() => void window.app.messagingDecide(contact.handle, 'accepted').then(setStatus)}
													>
														{t('settings.messaging.accept')}
													</Button>
													<Button
														type="button"
														variant="outline"
														onClick={() => void window.app.messagingDecide(contact.handle, 'blocked').then(setStatus)}
													>
														{t('settings.messaging.block')}
													</Button>
												</>
											}
										/>
									);
								})}
							</SettingsPanel>
						</SettingsSection>
					) : null}
					<SettingsSection title={t('settings.messaging.inbox')} description={t('settings.messaging.inboxDescription')}>
						<SettingsPanel>
							{status.inbox.filter((message) => accepted.has(message.from)).length === 0 ? (
								<SettingsRow title={t('settings.messaging.empty')} />
							) : (
								status.inbox
									.filter((message) => accepted.has(message.from))
									.slice()
									.reverse()
									.map((message) => (
										<SettingsRow
											key={message.id}
											title={
												<span className="flex items-center gap-2">
													{message.from}
													{message.read ? null : <Badge>{t('settings.messaging.unread')}</Badge>}
												</span>
											}
											description={<blockquote className="whitespace-pre-wrap border-l-2 pl-3">{message.body}</blockquote>}
											actionClassName="w-auto justify-end"
											actions={
												<>
													{message.read ? null : (
														<Button type="button" variant="outline" onClick={() => void window.app.messagingRead(message.id).then(setStatus)}>
															{t('settings.messaging.markRead')}
														</Button>
													)}
													<Button type="button" variant="outline" onClick={() => void window.app.messagingRemove(message.id).then(setStatus)}>
														{t('settings.messaging.delete')}
													</Button>
												</>
											}
										/>
									))
							)}
						</SettingsPanel>
					</SettingsSection>
					{status.outbox.length > 0 ? (
						<SettingsSection title={t('settings.messaging.outbox')} description={t('settings.messaging.outboxDescription')}>
							<SettingsPanel>
								{status.outbox
									.slice()
									.reverse()
									.map((item) => (
										<SettingsRow
											key={item.clientId}
											title={item.to}
											description={<blockquote className="whitespace-pre-wrap border-l-2 pl-3">{item.body}</blockquote>}
											actionClassName="w-auto justify-end"
											actions={<Badge variant="secondary">{t(`settings.messaging.state.${item.state}`)}</Badge>}
										/>
									))}
							</SettingsPanel>
						</SettingsSection>
					) : null}
				</>
			) : null}
		</SettingsPageShell>
	);
}
