import React from 'react';
import { useTranslation } from 'react-i18next';
import { Board } from '@/board/Board';
import { SettingsPageHeader, SettingsPageShell } from '../../components';

// The workspace board in Settings.
export default function BoardSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.board.title')} description={t('settings.board.description')} />
			<Board />
		</SettingsPageShell>
	);
}
