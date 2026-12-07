import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Code } from 'lucide-react';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SettingsRow } from '../../settings/components';
import { CodingAccount } from '../../settings/pages/coding/Account';
import { CodingAvatar } from '../../settings/pages/coding/Avatar';
import { CodingModel } from '../../settings/pages/coding/Model';

export function SetupCoding(): React.JSX.Element {
	const { t } = useTranslation();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);
	const [runtime, setRuntime] = useState<string | null>(null);
	const harness = harnesses?.find((item) => item.id === runtime);

	useEffect(() => {
		void window.coder
			.listHarnesses()
			.then(async (list) => {
				setHarnesses(list);
				if (list.length > 0) setRuntime((await window.coder.getSettings()).runtime);
			})
			.catch(() => setHarnesses([]));
	}, []);

	const choose = (id: string | null): void => {
		if (!id) return;
		setRuntime(id);
		void window.coder.getSettings(id).then((settings) => window.coder.saveSettings(settings));
	};

	return (
		<section aria-label="Coding" className="min-w-0">
			<h2 className="mb-2 px-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
				Coding
			</h2>
			<Card size="sm" className="gap-0! p-0!">
				<CardContent className="p-0!">
					<SettingsRow
						title="Coding harness"
						description={
							harnesses?.length === 0
								? t('settings.coding.noneDescription')
								: 'The agent the assistant hands coding work to. Optional.'
						}
						icon={Code}
						actionClassName="w-auto justify-end"
						actions={
							<Select value={runtime} onValueChange={choose} disabled={!harnesses?.length}>
								<SelectTrigger className="w-40 max-w-full text-xs [&_svg]:size-3" aria-label="Coding harness">
									<SelectValue placeholder={t('settings.coding.choose')}>{harness?.name}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{harnesses?.map((item) => (
										<SelectItem key={item.id} value={item.id}>
											{item.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						}
					/>
					{harness?.setup === 'model' ? (
						<SettingsRow
							title={harness.name}
							media={<CodingAvatar harness={harness} />}
							description={t('settings.coding.modelDescription')}
							actionClassName="w-auto justify-end"
							actions={<CodingModel key={harness.id} harness={harness.id} name={harness.name} />}
						/>
					) : harness ? (
						<CodingAccount key={harness.id} harness={harness} />
					) : null}
				</CardContent>
			</Card>
		</section>
	);
}
