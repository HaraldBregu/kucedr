import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CodingHarnessInfo } from '@shared/coding_types';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { CodingAccount } from './Account';
import { CodingApproval } from './Approval';
import { CodingAvatar } from './Avatar';
import { CodingEffort } from './Effort';
import { CodingModel } from './Model';

export default function CodingDetailPage(): React.JSX.Element {
	const { t } = useTranslation();
	const { harnessId = '' } = useParams<{ harnessId: string }>();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);
	const [changes, setChanges] = useState(0);

	useEffect(() => {
		void window.coder
			.listHarnesses()
			.then(setHarnesses)
			.catch(() => setHarnesses([]));
		void window.coder
			.listHarnesses(true)
			.then(setHarnesses)
			.catch(() => undefined);
	}, []);

	const harness = harnesses?.find((item) => item.id === harnessId);
	if (harnesses === null)
		return (
			<SettingsPageShell>
				<SettingsPanel>
					<SettingsLoadingRows rows={3} />
				</SettingsPanel>
			</SettingsPageShell>
		);
	if (!harness)
		return (
			<SettingsPageShell>
				<SettingsEmptyState title={t('settings.coding.notFound')} />
			</SettingsPageShell>
		);

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={harness.name}
				description={t(`settings.coding.descriptions.${harness.id}`, { defaultValue: harness.description })}
				iconNode={<CodingAvatar harness={harness} />}
				iconPosition="top"
			/>
			{harness.setup === 'model' ? null : (
				<SettingsSection title={t('settings.coding.account')}>
					<SettingsPanel>
						<CodingAccount harness={harness} showAccounts onChange={() => setChanges((count) => count + 1)} />
					</SettingsPanel>
				</SettingsSection>
			)}
			<SettingsSection title={t('settings.coding.modelTitle')}>
				<SettingsPanel>
					<SettingsRow
						title={t('settings.coding.model', { name: harness.name })}
						description={
							harness.setup === 'model' ? t('settings.coding.modelDescription') : t('settings.coding.modelHint')
						}
						actionClassName="w-auto justify-end"
						actions={
							<CodingModel
								key={changes}
								harness={harness.id}
								name={harness.name}
								{...(harness.setup === 'model' ? {} : { empty: t('settings.coding.noAgentModels') })}
							/>
						}
					/>
					<SettingsRow
						title={t('settings.coding.effort')}
						description={t('settings.coding.effortDescription')}
						actionClassName="w-auto justify-end"
						actions={<CodingEffort harness={harness.id} />}
					/>
				</SettingsPanel>
			</SettingsSection>
			<SettingsSection title={t('settings.coding.approvals')}>
				<SettingsPanel>
					<SettingsRow
						title={t('settings.coding.fullAccess')}
						description={t('settings.coding.fullAccessDescription')}
						actionClassName="w-auto justify-end"
						actions={<CodingApproval harness={harness.id} />}
					/>
				</SettingsPanel>
			</SettingsSection>
		</SettingsPageShell>
	);
}
