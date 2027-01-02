import { ShieldCheck } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { SettingsPageHeader, SettingsPageShell } from '../../components';
import { Encryption } from './Encryption';
import { Lock } from './Lock';
import { Personal } from './Personal';
import { Storage } from './Storage';
import { Keep } from './Keep';
import { Destinations } from './Destinations';
import { Sites } from './Sites';

export default function PrivacyPage(): React.JSX.Element {
	const { t } = useTranslation();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.privacy.title')}
				description={t('settings.privacy.description')}
				icon={ShieldCheck}
				iconPosition="top"
			/>
			<Lock />
			<Encryption />
			<Personal />
			<Keep />
			<Destinations />
			<Sites />
			<Storage />
		</SettingsPageShell>
	);
}
