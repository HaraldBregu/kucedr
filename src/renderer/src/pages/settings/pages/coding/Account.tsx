import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import type { CodingHarnessInfo, CodingProvider } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { SettingsRow } from '../../components';
import { CodingApiKey } from './ApiKey';
import { CodingAvatar } from './Avatar';
import { CodingPrompt, type CodingSignInStep } from './Prompt';

type Status = { provider?: CodingProvider; error?: string };

// A coding agent's account row: whether it is signed in, and Sign in or Sign out with its dialogs.
export function CodingAccount({
	harness,
	onClick,
	onChange,
}: {
	readonly harness: CodingHarnessInfo;
	readonly onClick?: () => void;
	readonly onChange?: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [status, setStatus] = useState<Status | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [signingIn, setSigningIn] = useState(false);
	const [step, setStep] = useState<CodingSignInStep | null>(null);

	const check = useCallback(() => {
		void window.coder
			.listModels(harness.id)
			.then((catalog) => setStatus({ provider: catalog.providers[0] }))
			.catch((reason: unknown) => setStatus({ error: reason instanceof Error ? reason.message : String(reason) }));
	}, [harness.id]);

	useEffect(check, [check]);

	const act = (action: () => Promise<unknown>): void => {
		setBusy(true);
		setError('');
		void action()
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => {
				setBusy(false);
				setStep(null);
				check();
				onChange?.();
			});
	};

	const signedIn = status?.provider?.configured === true;
	const managed = status?.provider?.managed === true;
	const description = error
		? error
		: !status
			? t('settings.coding.checking')
			: status.error
				? status.error
				: managed
					? t('settings.coding.installed')
					: t(signedIn ? 'settings.coding.signedIn' : 'settings.coding.signedOut');

	return (
		<SettingsRow
			title={harness.name}
			media={<CodingAvatar harness={harness} />}
			description={description}
			onClick={onClick}
			actionClassName="w-auto justify-end"
			actions={
				<div onClick={(event) => event.stopPropagation()}>
					{managed ? null : busy ? (
						<Button type="button" variant="outline" onClick={() => void window.coder.cancelLogin()}>
							<Loader2 aria-hidden="true" className="size-4 animate-spin" />
							{t('common.cancel', 'Cancel')}
						</Button>
					) : signedIn ? (
						<Button type="button" variant="outline" onClick={() => act(() => window.coder.disconnect(harness.id))}>
							{t('settings.coding.disconnect')}
						</Button>
					) : harness.setup === 'key' ? (
						<Button type="button" variant="outline" onClick={() => setSigningIn(true)}>
							{t('settings.coding.connect')}
						</Button>
					) : status && !status.error ? (
						<Button
							type="button"
							variant="outline"
							onClick={() =>
								act(() =>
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
					) : null}
					<CodingApiKey
						harness={signingIn ? harness : null}
						onCancel={() => setSigningIn(false)}
						onSave={(_, key) => {
							setSigningIn(false);
							act(() => window.coder.setApiKey(key, harness.id));
						}}
					/>
					<CodingPrompt
						name={harness.name}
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
				</div>
			}
		/>
	);
}
