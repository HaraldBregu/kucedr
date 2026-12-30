import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { BrainCircuit } from '@kucedr/icons';
import type { MemoryConfig } from '@shared/memory_types';
import { Switch } from '@/components/ui/switch';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import {
	SettingsLoadingRows,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { DataControls } from '../../components/data';
import { ModelProviderConfiguration } from '../../components/model-configuration';
import { initialModelConfigurationState } from '../../components/model-configuration-state';
import { Bots } from './Bots';
import { useMemoryConfig } from './config';
import { Remembered } from './Remembered';

export default function MemoryPage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { config, setConfig, error, groups } = useMemoryConfig();
	const [purges, setPurges] = useState(0);
	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.memory.title')}
				description={t('settings.memory.description')}
			/>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			{!config ? (
				<SettingsPanel>
					<SettingsLoadingRows rows={3} />
				</SettingsPanel>
			) : (
				<fieldset className="min-w-0 space-y-4">
					<SettingsPanel>
						<SettingsRow
							title={t('settings.memory.enabled')}
							description={t('settings.memory.enabledDescription')}
							actions={
								<Switch
									aria-label={t('settings.memory.enabled')}
									checked={config.enabled}
									onCheckedChange={(enabled) => setConfig({ ...config, enabled })}
								/>
							}
						/>
						<SettingsRow
							title={t('settings.memory.includeInPrompt')}
							description={t('settings.memory.includeInPromptDescription')}
							actions={
								<Switch
									aria-label={t('settings.memory.includeInPrompt')}
									checked={config.includeInPrompt}
									onCheckedChange={(includeInPrompt) => setConfig({ ...config, includeInPrompt })}
								/>
							}
						/>
						<ModelProviderConfiguration
							idPrefix="memory"
							triggerTitle={t('settings.memory.model')}
							description={t('settings.memory.modelDescription')}
							configState={{
								...initialModelConfigurationState,
								providers: groups.map((group) => group.provider),
								modelGroups: groups,
								providerId: config.providerId,
								modelId: config.modelId,
								loading: false,
								saving: false,
							}}
							icon={BrainCircuit}
							showSelectedModel
							buttonDropdown
							onOpen={() => navigate('/settings/memory/model')}
							onChange={(providerId, modelId) =>
								setConfig({ ...config, providerId, modelId, modelOptions: {} })
							}
						/>
						<SettingsRow
							title={t('settings.memory.type')}
							actions={
								<Select
									value={config.memoryType}
									onValueChange={(memoryType) =>
										setConfig({ ...config, memoryType: memoryType as MemoryConfig['memoryType'] })
									}
								>
									<SelectTrigger aria-label={t('settings.memory.type')} className="w-44">
										<SelectValue>{t(`settings.memory.${config.memoryType}`)}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{(['facts', 'summaries', 'both'] as const).map((value) => (
											<SelectItem key={value} value={value}>
												{t(`settings.memory.${value}`)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							}
						/>
					</SettingsPanel>
					<Remembered key={purges} />
					<Bots />
					<SettingsSection title={t('settings.dataControls.title')}>
						<DataControls kinds={['memory']} onPurged={() => setPurges((count) => count + 1)} />
					</SettingsSection>
				</fieldset>
			)}
		</SettingsPageShell>
	);
}
