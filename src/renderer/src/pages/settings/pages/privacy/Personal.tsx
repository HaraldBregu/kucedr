import { useEffect, useState } from 'react';
import { X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { MaskSettings } from '@shared/mask';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../components';

export function Personal(): React.JSX.Element {
	const { t } = useTranslation();
	const [settings, setSettings] = useState<MaskSettings | null>(null);
	const [draft, setDraft] = useState('');
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void window.app.getMask().then(
			(result) => {
				if (active) setSettings(result);
			},
			() => {
				if (active) setError(t('settings.privacy.personal.loadFailed'));
			}
		);
		return () => {
			active = false;
		};
	}, [t]);

	const save = async (next: MaskSettings): Promise<boolean> => {
		setError(null);
		try {
			setSettings(await window.app.setMask(next));
			return true;
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.privacy.personal.saveFailed'));
			return false;
		}
	};

	const add = async (): Promise<void> => {
		if (!settings || !draft.trim()) return;
		if (await save({ ...settings, terms: [...settings.terms, draft] })) setDraft('');
	};

	return (
		<SettingsSection
			title={t('settings.privacy.personal.title')}
			description={t('settings.privacy.personal.description')}
		>
			{settings && (
				<SettingsPanel>
					<SettingsRow
						title={t('settings.privacy.personal.details')}
						description={t('settings.privacy.personal.detailsDescription')}
						actions={
							<Switch
								aria-label={t('settings.privacy.personal.details')}
								checked={settings.personal}
								onCheckedChange={(personal) => void save({ ...settings, personal })}
							/>
						}
					/>
					{settings.terms.map((term) => (
						<SettingsRow
							key={term}
							title={term}
							actions={
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t('settings.privacy.personal.remove', { term })}
									onClick={() => void save({ ...settings, terms: settings.terms.filter((item) => item !== term) })}
								>
									<X />
								</Button>
							}
						/>
					))}
					<SettingsRow
						title={t('settings.privacy.personal.add')}
						description={t('settings.privacy.personal.addDescription')}
						actions={
							<form
								className="flex gap-2"
								onSubmit={(event) => {
									event.preventDefault();
									void add();
								}}
							>
								<Input
									value={draft}
									onChange={(event) => setDraft(event.target.value)}
									placeholder={t('settings.privacy.personal.placeholder')}
									aria-label={t('settings.privacy.personal.add')}
									className="w-48"
								/>
								<Button type="submit" variant="outline" disabled={!draft.trim()}>
									{t('settings.privacy.personal.addAction')}
								</Button>
							</form>
						}
					/>
				</SettingsPanel>
			)}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</SettingsSection>
	);
}
