import React from 'react';
import { useTranslation } from 'react-i18next';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsValue,
} from '../../../components';
import useKnowledge from '../state';

export default function SkippedPage(): React.JSX.Element {
	const { t } = useTranslation();
	const { status, loading } = useKnowledge();
	const result = status?.result;

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.knowledge.skippedTitle', { count: result?.skipped ?? 0 })}
				description={
					result &&
					Object.entries(result.skippedReasons)
						.map(([reason, count]) => t(`settings.knowledge.skipped.${reason}`, { count }))
						.join(' · ')
				}
			/>
			<SettingsPanel>
				{loading ? (
					<SettingsLoadingRows rows={3} />
				) : !result?.skipped ? (
					<SettingsEmptyState title={t('settings.knowledge.skippedTitle', { count: 0 })} />
				) : (
					<>
						{result.skippedFiles.map((file) => (
							<SettingsRow
								key={file.path}
								title={<span className="block truncate">{file.path}</span>}
								actions={
									<SettingsValue>{t(`settings.knowledge.reason.${file.reason}`)}</SettingsValue>
								}
							/>
						))}
						{result.skipped > result.skippedFiles.length && (
							<SettingsRow
								title={t('settings.knowledge.skippedMore', {
									count: result.skipped - result.skippedFiles.length,
								})}
							/>
						)}
					</>
				)}
			</SettingsPanel>
		</SettingsPageShell>
	);
}
