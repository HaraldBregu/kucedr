import React from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsPageHeader, SettingsPageShell, SettingsPanel } from '../../../components';
import { AgentMediaModelConfiguration } from '../media';
import { CHAT_MEDIA_MODELS, type ChatMediaModel } from '../mediamodels';

export default function MediaModelPage({
	kind,
}: {
	readonly kind: ChatMediaModel;
}): React.JSX.Element {
	const { t } = useTranslation();
	const item = CHAT_MEDIA_MODELS[kind];

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t(item.titleKey)} description={t(item.descriptionKey)} />
			<SettingsPanel>
				<AgentMediaModelConfiguration
					api={item.api()}
					capability={item.capability}
					idPrefix={`chat-${kind}`}
					title={t('settings.modelServices.model')}
					description={null}
					collapsible={false}
					showIcon={false}
					buttonDropdown
					buttonClassName="border-border dark:border-input"
					inlineAdvanced
				/>
			</SettingsPanel>
		</SettingsPageShell>
	);
}
