import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { SettingsLoadingRows, SettingsNotice, SettingsPanel, SettingsRow } from '../../components';

export function Personal(): React.JSX.Element {
	const { t } = useTranslation();
	const [enabled, setEnabled] = useState<boolean | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void window.app.getPersonal().then(
			(initial) => {
				if (active) setEnabled(initial);
			},
			() => {
				if (active) setError(t('settings.privacy.personal.loadFailed'));
			}
		);
		return () => {
			active = false;
		};
	}, [t]);

	const update = async (next: boolean): Promise<void> => {
		setBusy(true);
		setError(null);
		try {
			setEnabled(await window.app.setPersonal(next));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.privacy.personal.saveFailed'));
		} finally {
			setBusy(false);
		}
	};

	return (
		<>
			{(enabled !== null || !error) && (
				<SettingsPanel>
					{enabled !== null ? (
						<SettingsRow
							title={t('settings.privacy.personal.title')}
							description={t('settings.privacy.personal.description')}
							actions={
								<Switch
									aria-label={t('settings.privacy.personal.title')}
									checked={enabled}
									disabled={busy}
									onCheckedChange={(next) => void update(next)}
								/>
							}
						/>
					) : (
						<SettingsLoadingRows rows={1} />
					)}
				</SettingsPanel>
			)}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</>
	);
}
