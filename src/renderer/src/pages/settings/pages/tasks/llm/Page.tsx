import React from 'react';
import { useTranslation } from 'react-i18next';
import { ModelOptions } from '@/components/model-options';
import { SettingsPageHeader, SettingsPageShell, SettingsPanel } from '../../../components';
import { ModelProviderConfiguration } from '../../../components/model-configuration';
import { useTaskModel } from '../model';

export default function TaskLlmPage(): React.JSX.Element {
	const { t } = useTranslation();
	const { configState, inputs, modelOptions, handleChange, updateModelOption } = useTaskModel();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.llmModel')}
				description={t('settings.modelServices.modelDescription')}
			/>
			<SettingsPanel>
				<ModelProviderConfiguration
					configState={configState}
					idPrefix="task-runtime"
					triggerTitle={t('settings.modelServices.model')}
					collapsible={false}
					showIcon={false}
					showInlineError
					buttonDropdown
					onChange={(providerId, modelId) => void handleChange(providerId, modelId)}
				>
					<ModelOptions
						key={`${configState.providerId}:${configState.modelId}`}
						inputs={inputs}
						values={modelOptions}
						inlineAdvanced
						onChange={updateModelOption}
					/>
				</ModelProviderConfiguration>
			</SettingsPanel>
		</SettingsPageShell>
	);
}
