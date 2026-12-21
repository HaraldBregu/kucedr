import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MessagingStatus } from '@shared/messaging';
import { Switch } from '@/components/ui/switch';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../components';

export default function MessagingSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [status, setStatus] = useState<MessagingStatus | null>(null);
	const enabled = status?.enabled && status.available;
	useEffect(() => {
		void window.app.messagingStatus().then(setStatus);
	}, []);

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
					{status.address ? (
						<SettingsPanel>
							<SettingsRow
								title={t('settings.messaging.address')}
								description={t('settings.messaging.addressDescription', { address: status.address })}
							/>
						</SettingsPanel>
					) : null}
				</>
			) : null}
		</SettingsPageShell>
	);
}
