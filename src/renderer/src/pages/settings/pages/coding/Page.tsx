import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from '@kucedr/icons';
import type { CodingHarnessInfo } from '@shared/coding_types';
import {
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { CodingAccount } from './Account';
import { CodingAvatar } from './Avatar';
import { CodingModel } from './Model';

export default function CodingSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);
	const [error, setError] = useState('');

	useEffect(() => {
		void window.coder
			.listHarnesses()
			.then(setHarnesses)
			.catch((reason: unknown) => {
				setHarnesses([]);
				setError(reason instanceof Error ? reason.message : String(reason));
			});
		void window.coder
			.listHarnesses(true)
			.then(setHarnesses)
			.catch(() => undefined);
	}, []);

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.coding.title')} description={t('settings.coding.description')} />
			<SettingsSection title={t('settings.coding.agents')} description={t('settings.coding.agentsDescription')}>
				<SettingsPanel>
					{harnesses === null ? (
						<SettingsLoadingRows rows={1} />
					) : harnesses.length === 0 ? (
						<SettingsRow title={t('settings.coding.none')} description={t('settings.coding.noneDescription')} />
					) : null}
					{harnesses?.map((harness) => {
						const open = (): void => void navigate(`/settings/coding/${encodeURIComponent(harness.id)}`);
						return harness.setup === 'model' ? (
							<SettingsRow
								key={harness.id}
								title={harness.version ? `${harness.name} ${harness.version}` : harness.name}
								media={<CodingAvatar harness={harness} />}
								description={t('settings.coding.modelDescription')}
								onClick={open}
								actionClassName="w-auto justify-end"
								actions={
									<div onClick={(event) => event.stopPropagation()}>
										<CodingModel harness={harness.id} name={harness.name} />
									</div>
								}
							/>
						) : (
							<CodingAccount key={harness.id} harness={harness} onClick={open} />
						);
					})}
				</SettingsPanel>
			</SettingsSection>
			<SettingsSection title={t('settings.coding.approvals')}>
				<SettingsPanel>
					<SettingsRow title={t('settings.coding.ask')} description={t('settings.coding.askDescription')} />
				</SettingsPanel>
			</SettingsSection>
			{error ? (
				<SettingsNotice variant="destructive" icon={AlertCircle}>
					{error}
				</SettingsNotice>
			) : null}
		</SettingsPageShell>
	);
}
