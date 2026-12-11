import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsSection,
} from '../../components';
import Available from './Available';
import Installed from './Installed';

const PluginsPage = (): React.JSX.Element => {
	const { t } = useTranslation();
	const [successMessage, setSuccessMessage] = useState('');
	const [version, setVersion] = useState(0);

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.integrations.title')}
				description={t('settings.integrations.description')}
			/>
			{successMessage && <SettingsNotice autoDismiss>{successMessage}</SettingsNotice>}
			<SettingsSection title={t('settings.integrations.installed.title')}>
				<Installed version={version} onRemoved={() => setVersion((current) => current + 1)} />
			</SettingsSection>
			<SettingsSection title={t('settings.integrations.marketplace.title')}>
				<Available
					version={version}
					onInstalled={(name) => {
						setSuccessMessage(t('settings.integrations.uploaded', { name }));
						setVersion((current) => current + 1);
					}}
				/>
			</SettingsSection>
		</SettingsPageShell>
	);
};

export default PluginsPage;
