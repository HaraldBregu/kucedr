import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from '@kucedr/icons';
import type { CodingHarnessInfo, CodingProvider } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { SettingsRow } from '../../components';
import { CodingApiKey } from './ApiKey';
import { CodingAvatar } from './Avatar';
import { CodingPrompt, type CodingSignInStep } from './Prompt';

type Status = { provider?: CodingProvider; error?: string };

// A coding agent's account row: whether it is signed in, and Sign in or Sign out with its dialogs.
// Agents with several accounts keep each one: Sign in adds another, and `showAccounts` lists them
// with a Sign out each.
export function CodingAccount({
	harness,
	showAccounts,
	onDemand = false,
	onClick,
	onChange,
}: {
	readonly harness: CodingHarnessInfo;
	readonly showAccounts?: boolean;
	readonly onDemand?: boolean;
	readonly onClick?: () => void;
	readonly onChange?: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [asked, setAsked] = useState(!onDemand);
	const [status, setStatus] = useState<Status | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [signingIn, setSigningIn] = useState(false);
	const [step, setStep] = useState<CodingSignInStep | null>(null);

	const check = useCallback(() => {
		void window.coder
			.listModels(harness.id)
			.then((catalog) => setStatus({ provider: catalog.providers[0] }))
			.catch((reason: unknown) =>
				setStatus({ error: reason instanceof Error ? reason.message : String(reason) })
			);
	}, [harness.id]);

	useEffect(() => {
		if (asked) check();
	}, [asked, check]);

	const act = (action: () => Promise<unknown>): void => {
		setBusy(true);
		setError('');
		void action()
			.catch((reason: unknown) =>
				setError(reason instanceof Error ? reason.message : String(reason))
			)
			.finally(() => {
				setBusy(false);
				setStep(null);
				check();
				onChange?.();
			});
	};

	const connect = (): void =>
		act(() =>
			window.coder.connect((event) => {
				if (event.type === 'auth-url') {
					void window.app.openExternalUrl(event.url);
					if (event.instructions) setStep(event);
				} else if (event.type === 'device-code') {
					void window.app.openExternalUrl(event.verificationUri);
					setStep(event);
				} else if (event.type === 'prompt') setStep(event);
			}, harness.id)
		);

	const signedIn = status?.provider?.configured === true;
	const managed = status?.provider?.managed === true;
	const accounts = status?.provider?.accounts;
	const description = error
		? error
		: !status
			? t(asked ? 'settings.coding.checking' : 'settings.coding.checkDescription', {
					name: harness.name,
				})
			: status.error
				? status.error
				: managed
					? t('settings.coding.installed')
					: accounts?.length
						? t('settings.coding.signedInTo', {
								accounts: accounts.map((account) => account.name).join(', '),
							})
						: t(signedIn ? 'settings.coding.signedIn' : 'settings.coding.signedOut');

	return (
		<>
			<SettingsRow
				title={harness.version ? `${harness.name} ${harness.version}` : harness.name}
				media={<CodingAvatar harness={harness} />}
				description={description}
				onClick={onClick}
				actionClassName="w-auto justify-end"
				actions={
					<div onClick={(event) => event.stopPropagation()}>
						{!asked ? (
							<Button type="button" variant="outline" onClick={() => setAsked(true)}>
								{t('settings.coding.check')}
							</Button>
						) : managed ? null : busy ? (
							<Button
								type="button"
								variant="outline"
								onClick={() => void window.coder.cancelLogin()}
							>
								<Loader2 aria-hidden="true" className="size-4 animate-spin" />
								{t('common.cancel', 'Cancel')}
							</Button>
						) : accounts && !status?.error ? (
							<Button type="button" variant="outline" onClick={connect}>
								{t(accounts.length ? 'settings.coding.addAccount' : 'settings.coding.connect')}
							</Button>
						) : signedIn ? (
							<Button
								type="button"
								variant="outline"
								onClick={() => act(() => window.coder.disconnect(harness.id))}
							>
								{t('settings.coding.disconnect')}
							</Button>
						) : harness.setup === 'key' ? (
							<Button type="button" variant="outline" onClick={() => setSigningIn(true)}>
								{t('settings.coding.connect')}
							</Button>
						) : status && !status.error ? (
							<Button type="button" variant="outline" onClick={connect}>
								{t('settings.coding.connect')}
							</Button>
						) : null}
						<CodingApiKey
							harness={signingIn ? harness : null}
							onCancel={() => setSigningIn(false)}
							onSave={(_, key, provider) => {
								setSigningIn(false);
								act(() => window.coder.setApiKey(key, harness.id, provider));
							}}
						/>
						<CodingPrompt
							name={harness.name}
							step={step}
							onAnswer={(answer, provider) => {
								setStep(null);
								void window.coder.answerLogin(answer, provider);
							}}
							onCancel={() => {
								setStep(null);
								void window.coder.cancelLogin();
							}}
						/>
					</div>
				}
			/>
			{showAccounts
				? accounts?.map((account) => (
						<SettingsRow
							key={account.id}
							title={account.name}
							description={t('settings.coding.signedIn')}
							actionClassName="w-auto justify-end"
							actions={
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() => act(() => window.coder.disconnect(harness.id, account.id))}
								>
									{t('settings.coding.disconnect')}
								</Button>
							}
						/>
					))
				: null}
		</>
	);
}
