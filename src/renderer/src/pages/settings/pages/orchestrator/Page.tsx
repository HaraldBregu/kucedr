import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import type { PresetInfo } from '@shared/orchestrator';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../components';

const LABELS: Record<string, string> = {
	personal: 'settings.privacy.personal.details',
	sites: 'settings.privacy.sites.strict',
	keep: 'settings.privacy.keep.ask',
	tabs: 'settings.browser.reopenTabs',
};

export default function OrchestratorPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [presets, setPresets] = useState<PresetInfo[]>([]);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void window.app.getPresets().then(
			(result) => {
				if (active) setPresets(result);
			},
			() => {
				if (active) setError(t('settings.orchestrator.loadError'));
			}
		);
		return () => {
			active = false;
		};
	}, [t]);

	const save = async (id: string, enabled: boolean): Promise<void> => {
		setError(null);
		try {
			setPresets(await window.app.setPreset(id, enabled));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.orchestrator.saveError'));
		}
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.orchestrator.title')}
				description={t('settings.orchestrator.description')}
			/>
			{presets.map((preset) => {
				const title = t(`settings.orchestrator.presets.${preset.id}.title`);
				return (
					<SettingsPanel key={preset.id}>
						<SettingsRow
							title={title}
							description={t(`settings.orchestrator.presets.${preset.id}.description`)}
							actions={
								<Switch
									aria-label={title}
									checked={preset.active}
									disabled={preset.missing.length > 0}
									onCheckedChange={(next) => void save(preset.id, next)}
								/>
							}
						/>
						{preset.changes.map((change) => (
							<SettingsRow
								key={change.id}
								title={t(LABELS[change.id] ?? change.id)}
								description={
									preset.active
										? t(change.from ? 'settings.orchestrator.restoresOn' : 'settings.orchestrator.restoresOff')
										: t(change.to ? 'settings.orchestrator.turnsOn' : 'settings.orchestrator.turnsOff')
								}
							/>
						))}
						{preset.missing.length > 0 && (
							<SettingsRow
								title={t('settings.orchestrator.missing', { items: preset.missing.join(', ') })}
							/>
						)}
						{!preset.active && preset.changes.length === 0 && preset.missing.length === 0 && (
							<SettingsRow title={t('settings.orchestrator.none')} />
						)}
					</SettingsPanel>
				);
			})}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</SettingsPageShell>
	);
}
