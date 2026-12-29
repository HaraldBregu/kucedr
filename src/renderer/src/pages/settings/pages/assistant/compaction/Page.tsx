import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from '@kucedr/icons';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../../components';
import { useChatModel } from '../chatmodel';
import { CompactSelect } from '../compact';

export default function CompactionPage(): React.JSX.Element {
	const { t } = useTranslation();
	const model = useChatModel();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.compactModel')}
				description={t('settings.modelServices.compactModelDescription')}
			/>
			{model.state.error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{model.state.error}
				</SettingsNotice>
			)}
			<SettingsPanel>
				<SettingsRow
					title={t('settings.modelServices.model')}
					actions={<CompactSelect model={model} />}
				/>
			</SettingsPanel>
		</SettingsPageShell>
	);
}
