import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { CodingHarnessInfo, CodingProvider } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import {
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';

type Status = { provider?: CodingProvider; error?: string };

export default function CodeSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);
	const [status, setStatus] = useState<Record<string, Status>>({});
	const [busy, setBusy] = useState('');
	const [error, setError] = useState('');

	const check = useCallback((id: string) => {
		void window.coder
			.listModels(id)
			.then((catalog) => setStatus((previous) => ({ ...previous, [id]: { provider: catalog.providers[0] } })))
			.catch((reason: unknown) =>
				setStatus((previous) => ({
					...previous,
					[id]: { error: reason instanceof Error ? reason.message : String(reason) },
				}))
			);
	}, []);

	useEffect(() => {
		void window.coder
			.listHarnesses()
			.then((items) => {
				setHarnesses(items);
				for (const item of items) check(item.id);
			})
			.catch((reason: unknown) => {
				setHarnesses([]);
				setError(reason instanceof Error ? reason.message : String(reason));
			});
	}, [check]);

	const act = (id: string, action: () => Promise<unknown>): void => {
		setBusy(id);
		setError('');
		void action()
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => {
				setBusy('');
				check(id);
			});
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.code.title')} description={t('settings.code.description')} />
			<SettingsSection title={t('settings.code.agents')} description={t('settings.code.agentsDescription')}>
				<SettingsPanel>
					{harnesses === null ? (
						<SettingsLoadingRows rows={1} />
					) : harnesses.length === 0 ? (
						<SettingsRow title={t('settings.code.none')} description={t('settings.code.noneDescription')} />
					) : (
						harnesses.map((harness) => {
							const state = status[harness.id];
							const signedIn = state?.provider?.configured === true;
							return (
								<SettingsRow
									key={harness.id}
									title={harness.name}
									description={
										!state
											? t('settings.code.checking')
											: state.error
												? state.error
												: t(signedIn ? 'settings.code.signedIn' : 'settings.code.signedOut')
									}
									actionClassName="w-auto justify-end"
									actions={
										busy === harness.id ? (
											<Button type="button" variant="outline" onClick={() => void window.coder.cancelLogin()}>
												<Loader2 aria-hidden="true" className="size-4 animate-spin" />
												{t('common.cancel', 'Cancel')}
											</Button>
										) : signedIn ? (
											<Button
												type="button"
												variant="outline"
												disabled={Boolean(busy)}
												onClick={() => act(harness.id, () => window.coder.disconnect(harness.id))}
											>
												{t('settings.code.disconnect')}
											</Button>
										) : state && !state.error ? (
											<Button
												type="button"
												variant="outline"
												disabled={Boolean(busy)}
												onClick={() =>
													act(harness.id, () =>
														window.coder.connect((event) => {
															if (event.type === 'auth-url') void window.app.openExternalUrl(event.url);
														}, harness.id)
													)
												}
											>
												{t('settings.code.connect')}
											</Button>
										) : null
									}
								/>
							);
						})
					)}
				</SettingsPanel>
			</SettingsSection>
			<SettingsSection title={t('settings.code.approvals')}>
				<SettingsPanel>
					<SettingsRow title={t('settings.code.ask')} description={t('settings.code.askDescription')} />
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
