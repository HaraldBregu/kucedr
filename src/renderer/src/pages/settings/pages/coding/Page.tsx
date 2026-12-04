import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { CodingHarnessInfo, CodingProvider } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { ProviderAvatar } from '@/components/provider-avatar';
import {
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { CodingApiKey } from './ApiKey';
import { CodingModel } from './Model';
import { CodingPrompt, type CodingSignInStep } from './Prompt';

type Status = { provider?: CodingProvider; error?: string };

const avatar = (harness: CodingHarnessInfo): React.JSX.Element => (
	<ProviderAvatar
		providerId={harness.id}
		name={harness.name}
		iconLightUrl={harness.icon}
		iconDarkUrl={harness.iconDark ?? harness.icon}
	/>
);

export default function CodingSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [harnesses, setHarnesses] = useState<CodingHarnessInfo[] | null>(null);
	const [status, setStatus] = useState<Record<string, Status>>({});
	const [busy, setBusy] = useState('');
	const [error, setError] = useState('');
	const [signingIn, setSigningIn] = useState<CodingHarnessInfo | null>(null);
	const [step, setStep] = useState<CodingSignInStep | null>(null);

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
				for (const item of items) if (item.setup !== 'model') check(item.id);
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
				setStep(null);
				check(id);
			});
	};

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
					{harnesses === null || harnesses.length === 0 ? null : (
						harnesses.map((harness) => {
							if (harness.setup === 'model')
								return (
									<SettingsRow
										key={harness.id}
										title={harness.name}
										media={avatar(harness)}
										description={t('settings.coding.modelDescription')}
										actionClassName="w-auto justify-end"
										actions={<CodingModel harness={harness.id} name={harness.name} />}
									/>
								);
							const state = status[harness.id];
							const signedIn = state?.provider?.configured === true;
							const managed = state?.provider?.managed === true;
							return (
								<SettingsRow
									key={harness.id}
									title={harness.name}
									media={avatar(harness)}
									description={
										!state
											? t('settings.coding.checking')
											: state.error
												? state.error
												: managed
													? t('settings.coding.installed')
													: t(signedIn ? 'settings.coding.signedIn' : 'settings.coding.signedOut')
									}
									actionClassName="w-auto justify-end"
									actions={
										managed ? null : busy === harness.id ? (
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
												{t('settings.coding.disconnect')}
											</Button>
										) : harness.setup === 'key' ? (
											<Button
												type="button"
												variant="outline"
												disabled={Boolean(busy)}
												onClick={() => setSigningIn(harness)}
											>
												{t('settings.coding.connect')}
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
															else if (event.type === 'device-code') {
																void window.app.openExternalUrl(event.verificationUri);
																setStep(event);
															} else if (event.type === 'prompt') setStep(event);
														}, harness.id)
													)
												}
											>
												{t('settings.coding.connect')}
											</Button>
										) : null
									}
								/>
							);
						})
					)}
				</SettingsPanel>
			</SettingsSection>
			<CodingApiKey
				harness={signingIn}
				onCancel={() => setSigningIn(null)}
				onSave={(harness, key) => {
					setSigningIn(null);
					act(harness.id, () => window.coder.setApiKey(key, harness.id));
				}}
			/>
			<CodingPrompt
				name={harnesses?.find((harness) => harness.id === busy)?.name ?? ''}
				step={step}
				onAnswer={(answer) => {
					setStep(null);
					void window.coder.answerLogin(answer);
				}}
				onCancel={() => {
					setStep(null);
					void window.coder.cancelLogin();
				}}
			/>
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
