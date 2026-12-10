import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import type { PresetChange, PresetInfo, PresetOption } from '@shared/presets';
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
	theme: 'settings.presets.theme',
	specialist: 'settings.presets.specialist',
};

export default function PresetsPage(): React.JSX.Element {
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
				if (active) setError(t('settings.presets.loadError'));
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

	const describe = ({ from, to }: PresetChange, active: boolean): string => {
		if (typeof to === 'boolean')
			return active
				? t(from ? 'settings.presets.restoresOn' : 'settings.presets.restoresOff')
				: t(to ? 'settings.presets.turnsOn' : 'settings.presets.turnsOff');
		const value = (entry: PresetChange['to']): string =>
			typeof entry === 'string' ? entry : t('settings.presets.default');
		return active
			? t('settings.presets.restoresTo', { value: value(from) })
			: t('settings.presets.setsTo', { value: value(to) });
	};

	const run = async (action: Promise<PresetInfo[]>): Promise<void> => {
		setError(null);
		try {
			setPresets(await action);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.presets.saveError'));
		}
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.presets.title')}
				description={t('settings.presets.description')}
			/>
			{presets.map((preset) => {
				const title = preset.name;
				return (
					<SettingsPanel key={preset.id}>
						<SettingsRow
							title={title}
							description={
								preset.description ?? preset.switches.map((id) => label({ id })).join(', ')
							}
							actions={
								<>
									{preset.custom && !preset.active && (
										<Button
											variant="ghost"
											onClick={() => void run(window.app.removePreset(preset.id))}
										>
											{t('settings.presets.new.delete')}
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
								description={describe(change, preset.active)}
							/>
						))}
						{preset.missing.length > 0 && (
							<SettingsRow
								title={t('settings.presets.missing', { items: preset.missing.map((id) => label({ id })).join(', ') })}
							/>
						)}
						{!preset.active && preset.changes.length === 0 && preset.missing.length === 0 && (
							<SettingsRow title={t('settings.presets.none')} />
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
