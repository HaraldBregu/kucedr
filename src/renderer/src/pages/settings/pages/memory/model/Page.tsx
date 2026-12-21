import React from 'react';
import { useTranslation } from 'react-i18next';
import { ModelOptions } from '@/components/model-options';
import { updateModelOptions } from '@/lib/options';
import {
	SettingsLoadingRows,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
} from '../../../components';
import { ModelProviderConfiguration } from '../../../components/model-configuration';
import { initialModelConfigurationState } from '../../../components/model-configuration-state';
import { useMemoryConfig } from '../config';

export default function MemoryModelPage(): React.JSX.Element {
	const { t } = useTranslation();
	const { config, setConfig, error, groups, inputs } = useMemoryConfig();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.memory.model')}
				description={t('settings.memory.modelDescription')}
			/>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			<SettingsPanel>
				{!config ? (
					<SettingsLoadingRows rows={2} />
				) : (
					<ModelProviderConfiguration
						idPrefix="memory"
						triggerTitle={t('settings.modelServices.model')}
						configState={{
							...initialModelConfigurationState,
							providers: groups.map((group) => group.provider),
							modelGroups: groups,
							providerId: config.providerId,
							modelId: config.modelId,
							loading: false,
							saving: false,
						}}
						collapsible={false}
						showIcon={false}
						buttonDropdown
						onChange={(providerId, modelId) =>
							setConfig({ ...config, providerId, modelId, modelOptions: {} })
						}
					>
						<ModelOptions
							key={`${config.providerId}:${config.modelId}`}
							inputs={inputs}
							values={config.modelOptions}
							inlineAdvanced
							onChange={(path, value) =>
								setConfig({
									...config,
									modelOptions: updateModelOptions(config.modelOptions, path, value),
								})
							}
						/>
					</ModelProviderConfiguration>
				)}
			</SettingsPanel>
		</SettingsPageShell>
	);
}
