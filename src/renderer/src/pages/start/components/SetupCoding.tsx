import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { Card, CardContent } from '@/components/ui/card';
import { SettingsRow } from '../../settings/components';
import { CodingAccount } from '../../settings/pages/coding/Account';
import { CodingAvatar } from '../../settings/pages/coding/Avatar';
import { CodingModel } from '../../settings/pages/coding/Model';

export function SetupCoding(): React.JSX.Element | null {
	const { t } = useTranslation();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);

	useEffect(() => {
		void window.coder
			.listHarnesses()
			.then(setHarnesses)
			.catch(() => setHarnesses([]));
	}, []);

	if (!harnesses?.length) return null;
	return (
		<section aria-label={t('start.coding')} className="min-w-0">
			<h2 className="mb-2 px-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
				{t('start.coding')}
			</h2>
			<Card size="sm" className="gap-0! p-0!">
				<CardContent className="p-0!">
					{harnesses.map((harness) =>
						harness.setup === 'model' ? (
							<SettingsRow
								key={harness.id}
								title={harness.name}
								media={<CodingAvatar harness={harness} />}
								description={t('settings.coding.modelDescription')}
								actionClassName="w-auto justify-end"
								actions={<CodingModel harness={harness.id} name={harness.name} />}
							/>
						) : (
							<CodingAccount key={harness.id} harness={harness} onDemand />
						)
					)}
				</CardContent>
			</Card>
		</section>
	);
}
