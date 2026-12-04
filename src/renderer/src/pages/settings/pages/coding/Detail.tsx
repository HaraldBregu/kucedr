import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Package } from 'lucide-react';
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
import { CodingAvatar } from './Avatar';
import { CodingModel } from './Model';

export default function CodingDetailPage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { harnessId = '' } = useParams<{ harnessId: string }>();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);
	const [changes, setChanges] = useState(0);

	useEffect(() => {
		void window.coder
			.listHarnesses()
			.then(setHarnesses)
			.catch(() => setHarnesses([]));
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
				description={harness.description}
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
				</SettingsPanel>
			</SettingsSection>
			<SettingsSection title={t('settings.coding.plugin')}>
				<SettingsPanel>
					<SettingsRow
						title={harness.provider.name}
						description={t('settings.coding.pluginDescription')}
						icon={Package}
						onClick={() => void navigate(`/settings/plugins/${encodeURIComponent(harness.id)}`)}
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</SettingsPanel>
			</SettingsSection>
		</SettingsPageShell>
	);
}
