import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { SettingsPanel, SettingsRow } from '@/pages/settings/components';

interface ExcludedProps {
	readonly folders: readonly string[];
	readonly onPick: () => void;
	readonly onRemove: (folder: string) => void;
}

export function Excluded({ folders, onPick, onRemove }: ExcludedProps): ReactElement {
	const { t } = useTranslation();
	return (
		<SettingsPanel>
			<SettingsRow title={t('spaces.excluded')} description={t('spaces.excludedHint')}>
				<Button type="button" variant="outline" size="sm" onClick={onPick}>
					{t('spaces.exclude')}
				</Button>
			</SettingsRow>
			{folders.map((folder) => (
				<SettingsRow key={folder} title={<span className="break-all font-normal">{folder}</span>}>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						aria-label={t('spaces.include', { folder })}
						onClick={() => onRemove(folder)}
					>
						{t('common.remove')}
					</Button>
				</SettingsRow>
			))}
		</SettingsPanel>
	);
}
