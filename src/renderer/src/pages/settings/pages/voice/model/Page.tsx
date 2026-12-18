import React from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsPageHeader, SettingsPageShell, SettingsPanel } from '../../../components';
import VoiceConfiguration from '../../assistant/voice';

export default function VoiceModelPage(): React.JSX.Element {
	const { t } = useTranslation();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.voiceConfiguration')}
				description={t('settings.modelServices.realtimeConversationDescription')}
			/>
			<SettingsPanel>
				<VoiceConfiguration
					title={t('settings.modelServices.model')}
					collapsible={false}
					showSelectedModel
					buttonDropdown
				/>
			</SettingsPanel>
		</SettingsPageShell>
	);
}
