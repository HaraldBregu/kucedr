import React, { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, Eye, EyeOff, LoaderCircle, Mail } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { handleExternalLinkClick } from '@/lib/external-links';
import { cn } from '@/lib/utils';

type Mode = 'signIn' | 'signUp' | 'forgot';

export function AuthStep({ embedded = false }: { readonly embedded?: boolean }): React.JSX.Element {
	const { t } = useTranslation();
	const { state } = useAuth();
	const [mode, setMode] = useState<Mode>('signIn');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [confirmation, setConfirmation] = useState('');
	const [showPassword, setShowPassword] = useState(false);
	const [busy, setBusy] = useState(false);
	const [googleBusy, setGoogleBusy] = useState(false);
	const [error, setError] = useState('');
	const [forgotSent, setForgotSent] = useState(false);
	const [dismissedConfirmation, setDismissedConfirmation] = useState(false);

	const recovery = state.status === 'recovery';
	const showConfirmation = state.status === 'confirmationRequired' && !dismissedConfirmation;
	const title = recovery
		? t('start.auth.titleRecovery')
		: mode === 'signUp'
			? t('start.auth.titleSignUp')
			: mode === 'forgot'
				? t('start.auth.titleForgot')
				: t('start.auth.titleSignIn');
	const description = recovery
		? t('start.auth.descriptionRecovery')
		: mode === 'signUp'
			? t('start.auth.descriptionSignUp')
			: mode === 'forgot'
				? t('start.auth.descriptionForgot')
				: t('start.auth.descriptionSignIn');

	const switchMode = (next: Mode): void => {
		setMode(next);
		setError('');
		setPassword('');
		setConfirmation('');
		setForgotSent(false);
	};

	const submit = async (event: React.FormEvent): Promise<void> => {
		event.preventDefault();
		setError('');
		if ((mode === 'signUp' || recovery) && password !== confirmation) {
			setError(t('start.auth.mismatch'));
			return;
		}
		setBusy(true);
		try {
			if (recovery) await window.auth.updatePassword(password);
			else if (mode === 'signUp') {
				setDismissedConfirmation(false);
				await window.auth.signUp({ email, password });
			} else if (mode === 'forgot') {
				await window.auth.requestPasswordReset(email);
				setForgotSent(true);
			} else await window.auth.signIn({ email, password });
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('start.auth.failed'));
		} finally {
			setBusy(false);
		}
	};

	const signInWithGoogle = async (): Promise<void> => {
		setError('');
		setGoogleBusy(true);
		try {
			await window.auth.signInWithGoogle();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('start.auth.googleFailed'));
		} finally {
			setGoogleBusy(false);
		}
	};

	const disabled = busy || googleBusy;
	const frame = embedded ? '' : 'flex min-h-full items-center justify-center px-6 py-8';
	const card = embedded ? 'bg-transparent! py-0 ring-0' : undefined;
	const visibleError = error || state.error;

	if (state.status === 'unconfigured') {
		return (
			<div className={frame}>
				<Card className={cn('w-full max-w-sm', card)}>
					<CardHeader>
						<h1 className="text-3xl font-medium leading-snug">{t('start.auth.unavailableTitle')}</h1>
						<CardDescription>
							{t('start.auth.unavailableDescription')}
						</CardDescription>
					</CardHeader>
				</Card>
			</div>
		);
	}

	if (showConfirmation) {
		return (
			<div className={frame}>
				<Card className={cn('w-full max-w-sm', card)}>
					<CardHeader className="items-center text-center">
						<div className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
							<Mail className="size-5" aria-hidden="true" />
						</div>
						<h1 className="text-3xl font-medium leading-snug">{t('start.auth.checkEmail')}</h1>
						<CardDescription>
							{t('start.auth.confirmationSent', { email: state.email ?? t('start.auth.yourEmail') })}
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-2">
						<Button
							type="button"
							variant="outline"
							disabled={busy}
							onClick={() => {
								setBusy(true);
								void window.auth
									.resendConfirmation(state.email ?? email)
									.catch((cause) =>
										setError(cause instanceof Error ? cause.message : t('start.auth.resendFailed'))
									)
									.finally(() => setBusy(false));
							}}
						>
							{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
							{t('start.auth.resend')}
						</Button>
						<Button
							type="button"
							variant="ghost"
							onClick={() => {
								setDismissedConfirmation(true);
								switchMode('signIn');
							}}
						>
							{t('start.auth.backToSignIn')}
						</Button>
						{visibleError ? (
							<p className="text-xs text-destructive" role="alert">
								{visibleError}
							</p>
						) : null}
					</CardContent>
				</Card>
			</div>
		);
	}

	return (
		<div className={embedded ? '' : 'flex min-h-full items-center justify-center px-4 py-8 sm:px-6'}>
			<div className="flex w-full max-w-sm flex-col gap-6">
				<Card className={card}>
					<CardHeader className="text-center">
						<CardTitle className="text-3xl">
							<h1 className="text-3xl font-medium leading-snug">{title}</h1>
						</CardTitle>
						<CardDescription>{description}</CardDescription>
					</CardHeader>
					<CardContent>
						{forgotSent ? (
							<div className="flex flex-col gap-4 text-center" role="status" aria-live="polite">
								<CheckCircle2 className="mx-auto size-8 text-primary" aria-hidden="true" />
								<p className="text-sm">{t('start.auth.recoverySent')}</p>
								<Button
									type="button"
									variant="outline"
									className="w-full"
									onClick={() => switchMode('signIn')}
								>
									{t('start.auth.backToSignIn')}
								</Button>
							</div>
						) : (
							<form onSubmit={submit}>
								<div className="flex w-full flex-col gap-4">
									{!recovery && mode !== 'forgot' ? (
										<>
											<Button
												type="button"
												variant="outline"
												size="lg"
												className="w-full"
												disabled={disabled}
												onClick={() => void signInWithGoogle()}
											>
												{googleBusy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
												{mode === 'signUp' ? t('start.auth.googleSignUp') : t('start.auth.googleSignIn')}
											</Button>
											<div className="-my-1 flex h-5 items-center gap-2 text-xs text-muted-foreground">
												<span className="h-px flex-1 bg-border" />
												{t('start.auth.orContinue')}
												<span className="h-px flex-1 bg-border" />
											</div>
										</>
									) : null}
									{!recovery ? (
										<Field>
											<Label htmlFor="auth-email">{t('start.auth.email')}</Label>
											<Input
												id="auth-email"
												type="email"
												autoComplete="email"
												placeholder={t('start.auth.emailPlaceholder')}
												autoFocus
												required
												value={email}
												disabled={disabled}
												onChange={(event) => setEmail(event.target.value)}
											/>
										</Field>
									) : null}
									{mode !== 'forgot' || recovery ? (
										<Field>
											<div className="flex items-center justify-between">
												<Label htmlFor="auth-password">
													{recovery ? t('start.auth.newPassword') : t('start.auth.password')}
												</Label>
												{mode === 'signIn' && !recovery ? (
													<Button
														type="button"
														variant="link"
														size="xs"
														className="h-auto px-0"
														onClick={() => switchMode('forgot')}
													>
														{t('start.auth.forgotPassword')}
													</Button>
												) : null}
											</div>
											<div className="relative">
												<Input
													id="auth-password"
													type={showPassword ? 'text' : 'password'}
													autoComplete={
														mode === 'signIn' && !recovery ? 'current-password' : 'new-password'
													}
													minLength={mode === 'signIn' && !recovery ? undefined : 8}
													required
													value={password}
													disabled={disabled}
													onChange={(event) => setPassword(event.target.value)}
												/>
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="absolute right-1 top-1 size-8"
													aria-label={showPassword ? t('start.auth.hidePassword') : t('start.auth.showPassword')}
													onClick={() => setShowPassword((visible) => !visible)}
												>
													{showPassword ? <EyeOff /> : <Eye />}
												</Button>
											</div>
										</Field>
									) : null}
									{mode === 'signUp' || recovery ? (
										<Field>
											<Label htmlFor="auth-confirmation">{t('start.auth.confirmPassword')}</Label>
											<Input
												id="auth-confirmation"
												type={showPassword ? 'text' : 'password'}
												autoComplete="new-password"
												minLength={8}
												required
												value={confirmation}
												disabled={disabled}
												onChange={(event) => setConfirmation(event.target.value)}
											/>
										</Field>
									) : null}
									{visibleError ? (
										<div
											className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive"
											role="alert"
										>
											<AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
											<span>{visibleError}</span>
										</div>
									) : null}
									<Button type="submit" size="lg" className="w-full" disabled={disabled}>
										{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
										{recovery
											? t('start.auth.updatePassword')
											: mode === 'signUp'
												? t('start.auth.createAccount')
												: mode === 'forgot'
													? t('start.auth.sendRecovery')
													: t('start.auth.signIn')}
									</Button>
									{!recovery ? (
										<p className="text-muted-foreground text-center text-sm leading-normal">
											{mode === 'signUp'
												? `${t('start.auth.haveAccount')} `
												: mode === 'forgot'
													? ''
													: `${t('start.auth.noAccount')} `}
											<Button
												type="button"
												variant="link"
												size="xs"
												className="h-auto px-0 font-medium"
												onClick={() =>
													switchMode(
														mode === 'signUp' ? 'signIn' : mode === 'forgot' ? 'signIn' : 'signUp'
													)
												}
											>
												{mode === 'signUp'
													? t('start.auth.signIn')
													: mode === 'forgot'
														? t('start.auth.backToSignIn')
														: t('start.auth.createAnAccount')}
											</Button>
										</p>
									) : null}
								</div>
							</form>
						)}
						{state.persistence === 'memory' ? (
							<p className="mt-3 text-center text-xs leading-4 text-muted-foreground">
								{t('start.auth.notPersisted')}
							</p>
						) : null}
					</CardContent>
				</Card>
				{!recovery && mode !== 'forgot' ? (
					<p className="text-muted-foreground px-6 text-center text-sm leading-normal">
						<Trans
							i18nKey="start.auth.legal"
							components={{
								terms: <a href={__APP_LINKS__.terms} onClick={handleExternalLinkClick} />,
								privacy: <a href={__APP_LINKS__.privacy} onClick={handleExternalLinkClick} />,
							}}
						/>
					</p>
				) : null}
			</div>
		</div>
	);
}
