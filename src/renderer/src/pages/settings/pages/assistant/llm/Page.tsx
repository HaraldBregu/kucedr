import React from 'react';
import { useTranslation } from 'react-i18next';
import { ModelOptions } from '@/components/model-options';
import { SettingsPageHeader, SettingsPageShell, SettingsPanel } from '../../../components';
import { ModelProviderConfiguration } from '../../../components/model-configuration';
import { useChatModel } from '../chatmodel';

export default function LlmPage(): React.JSX.Element {
	const { t } = useTranslation();
	const { state, modelOptions, inputs, updateModelOption, handleChange } = useChatModel();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.modelServices.llmModel')}
				description={t('settings.modelServices.modelDescription')}
			/>
			<SettingsPanel>
				<ModelProviderConfiguration
					configState={state}
					idPrefix="assistant"
					triggerTitle={t('settings.modelServices.model')}
					collapsible={false}
					showIcon={false}
					showInlineError
					buttonDropdown
					buttonClassName="border-border dark:border-input"
					onChange={(providerId, modelId) => void handleChange(providerId, modelId)}
				>
					<ModelOptions
						key={`${state.providerId}:${state.modelId}`}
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
