import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import type { PresetInfo, PresetOption } from '@shared/orchestrator';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../components';
import { Editor } from './Editor';

const LABELS: Record<string, string> = {
	personal: 'settings.privacy.personal.details',
	sites: 'settings.privacy.sites.strict',
	keep: 'settings.privacy.keep.ask',
	tabs: 'settings.browser.reopenTabs',
};

export default function OrchestratorPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [presets, setPresets] = useState<PresetInfo[]>([]);
	const [options, setOptions] = useState<PresetOption[]>([]);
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

	useEffect(() => {
		void window.app.getPresetOptions().then(setOptions, () => undefined);
	}, [presets]);

	const label = (option: PresetOption): string =>
		LABELS[option.id]
			? t(LABELS[option.id])
			: (option.name ?? options.find((entry) => entry.id === option.id)?.name ?? option.id);

	const run = async (action: Promise<PresetInfo[]>): Promise<void> => {
		setError(null);
		try {
			setPresets(await action);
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
				const title = preset.name ?? t(`settings.orchestrator.presets.${preset.id}.title`);
				return (
					<SettingsPanel key={preset.id}>
						<SettingsRow
							title={title}
							description={
								preset.name
									? preset.switches.map((id) => label({ id })).join(', ')
									: t(`settings.orchestrator.presets.${preset.id}.description`)
							}
							actions={
								<>
									{preset.name && !preset.active && (
										<Button
											variant="ghost"
											onClick={() => void run(window.app.removePreset(preset.id))}
										>
											{t('settings.orchestrator.new.delete')}
										</Button>
									)}
									<Switch
										aria-label={title}
										checked={preset.active}
										disabled={preset.missing.length > 0}
										onCheckedChange={(next) => void run(window.app.setPreset(preset.id, next))}
									/>
								</>
							}
						/>
						{preset.changes.map((change) => (
							<SettingsRow
								key={change.id}
								title={label({ id: change.id })}
								description={
									preset.active
										? t(change.from ? 'settings.orchestrator.restoresOn' : 'settings.orchestrator.restoresOff')
										: t(change.to ? 'settings.orchestrator.turnsOn' : 'settings.orchestrator.turnsOff')
								}
							/>
						))}
						{preset.missing.length > 0 && (
							<SettingsRow
								title={t('settings.orchestrator.missing', { items: preset.missing.map((id) => label({ id })).join(', ') })}
							/>
						)}
						{!preset.active && preset.changes.length === 0 && preset.missing.length === 0 && (
							<SettingsRow title={t('settings.orchestrator.none')} />
						)}
					</SettingsPanel>
				);
			})}
			<Editor
				options={options}
				label={label}
				onSave={(name, ids) =>
					run(window.app.savePreset(name, Object.fromEntries(ids.map((id) => [id, true]))))
				}
			/>
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</SettingsPageShell>
	);
}
