import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { keepLessAvailable } from '@/lib/keep';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../components';

export function Keep(): React.JSX.Element | null {
	const { t } = useTranslation();
	const [enabled, setEnabled] = useState<boolean | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void keepLessAvailable()
			.then((available) => (available ? window.app.getKeepLess() : null))
			.then(
				(result) => {
					if (active) setEnabled(result);
				},
				() => {
					if (active) setError(t('settings.privacy.keep.loadFailed'));
				}
			);
		return () => {
			active = false;
		};
	}, [t]);

	const save = async (next: boolean): Promise<void> => {
		setError(null);
		try {
			setEnabled(await window.app.setKeepLess(next));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.privacy.keep.saveFailed'));
		}
	};

	if (enabled === null && !error) return null;

	return (
		<SettingsSection title={t('settings.privacy.keep.title')} description={t('settings.privacy.keep.description')}>
			{enabled !== null && (
				<SettingsPanel>
					<SettingsRow
						title={t('settings.privacy.keep.ask')}
						description={t('settings.privacy.keep.askDescription')}
						actions={
							<Switch
								aria-label={t('settings.privacy.keep.ask')}
								checked={enabled}
								onCheckedChange={(next) => void save(next)}
							/>
						}
					/>
				</SettingsPanel>
			)}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</SettingsSection>
	);
}
