import React, { useCallback, useEffect, useState } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import type { AccountUsage } from '@shared/auth_types';
import { AlertCircle, LoaderCircle } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { SignIn } from '@/components/app/SignIn';
import { Activity, type ActivityRange } from './Activity';
import { Credits } from './Credits';
import { ActivityHeader } from './Header';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
	SettingsValue,
} from '../../components';

const AccountPage: React.FC = () => {
	const { t } = useTranslation();
	const { state, localOnly } = useAuth();
	const [signInOpen, setSignInOpen] = useState(false);
	const [sessionBusy, setSessionBusy] = useState(false);
	const [error, setError] = useState('');
	const [activityRange, setActivityRange] = useState<ActivityRange>('untilToday');
	const signedIn = state.status === 'signedIn' && !localOnly;
	const [usage, setUsage] = useState<AccountUsage | null>(null);
	const [usageError, setUsageError] = useState('');
	const loadUsage = useCallback((): void => {
		void window.auth
			.usage()
			.then((next) => {
				setUsage(next);
				setUsageError('');
			})
			.catch((cause) => setUsageError(cause instanceof Error ? cause.message : i18next.t('settings.account.usageFailed', 'Could not load usage.')));
	}, []);
	useEffect(() => {
		if (signedIn) return loadUsage();
		setUsage(null);
		setUsageError('');
	}, [signedIn, loadUsage]);

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.tabs.account', 'Account')}
				description={t('settings.account.description', 'Manage your sign-in status.')}
				action={
					!signedIn ? (
						<Button type="button" size="xs" onClick={() => setSignInOpen(true)}>
							{t('settings.account.login', 'Login')}
						</Button>
					) : undefined
				}
			/>
			<SignIn open={signInOpen && !signedIn} onOpenChange={setSignInOpen} />
			<section className="my-2 flex flex-col gap-4">
				<ActivityHeader range={activityRange} onRangeChange={setActivityRange} />
				<Activity range={activityRange} />
			</section>
			{error || usageError ? (
				<SettingsNotice icon={AlertCircle} variant="destructive">
					{error || usageError}
				</SettingsNotice>
			) : null}
			{signedIn ? (
				<>
					<SettingsSection title={t('settings.account.identity', 'Identity')}>
						<SettingsPanel>
							<SettingsRow title={t('settings.channels.status', 'Status')}>
								<SettingsValue>{t('settings.coding.signedIn', 'Signed in')}</SettingsValue>
							</SettingsRow>
							<SettingsRow title={t('start.auth.email', 'Email')}>
								<SettingsValue>{state.user?.email ?? t('settings.permissions.sandboxUnavailable', 'Unavailable')}</SettingsValue>
							</SettingsRow>
							<SettingsRow title={t('settings.account.id', 'Account ID')}>
								<SettingsValue>{state.user?.id ?? t('settings.permissions.sandboxUnavailable', 'Unavailable')}</SettingsValue>
							</SettingsRow>
						</SettingsPanel>
					</SettingsSection>
					{usage ? (
						<SettingsSection title={t('settings.account.plan', 'Plan & usage')}>
							<SettingsPanel>
								<SettingsRow title={t('settings.account.monthlyTokens', 'Monthly tokens')}>
									<SettingsValue>{usage.monthlyTokens.toLocaleString()}</SettingsValue>
								</SettingsRow>
								<SettingsRow title={t('settings.cron.ceilings.spent', 'Used this month')}>
									<SettingsValue>{usage.used.toLocaleString()}</SettingsValue>
								</SettingsRow>
								<SettingsRow title={t('settings.account.remaining', 'Remaining')}>
									<SettingsValue>{usage.remaining.toLocaleString()}</SettingsValue>
								</SettingsRow>
								<SettingsRow title={t('settings.account.resets', 'Resets')}>
									<SettingsValue>{new Date(usage.periodEnd).toLocaleDateString()}</SettingsValue>
								</SettingsRow>
								{(
									[
										[t('navigationBar.chat', 'Chat'), usage.byKind.llm],
										[
											t('settings.tabs.voice', 'Voice'),
											usage.used - usage.byKind.llm - usage.byKind.stt - usage.byKind.image,
										],
										[t('settings.modelServices.transcriptionName', 'Transcription'), usage.byKind.stt],
										[t('settings.library.filters.images', 'Images'), usage.byKind.image],
									] as const
								).map(([title, used]) => (
									<SettingsRow key={title} title={title}>
										<SettingsValue>{used.toLocaleString()}</SettingsValue>
									</SettingsRow>
								))}
							</SettingsPanel>
						</SettingsSection>
					) : null}
					<Credits key={state.user?.id} balance={usage?.purchased} onRefresh={loadUsage} />
					<SettingsSection title={t('settings.account.session', 'Session')}>
						<SettingsPanel>
							<SettingsRow
								title={t('settings.sidebar.signOut', 'Sign out')}
								description={t('settings.account.signOutDescription', 'You can continue using Kucedr on this device after signing out.')}
							>
								<Button
									type="button"
									size="xs"
									variant="outline"
									disabled={sessionBusy}
									onClick={() => {
										setError('');
										void window.win
											.confirmSignOut()
											.then((confirmed) => {
												if (!confirmed) return;
												setSessionBusy(true);
												void window.auth
													.signOut()
													.catch((cause) =>
														setError(cause instanceof Error ? cause.message : t('settings.account.signOutFailed', 'Could not sign out.'))
													)
													.finally(() => setSessionBusy(false));
											})
											.catch((cause) =>
												setError(cause instanceof Error ? cause.message : t('settings.account.signOutFailed', 'Could not sign out.'))
											);
									}}
								>
									{sessionBusy ? (
										<LoaderCircle className="animate-spin" aria-hidden="true" />
									) : null}
									{t('settings.sidebar.signOut', 'Sign out')}
								</Button>
							</SettingsRow>
						</SettingsPanel>
					</SettingsSection>
				</>
			) : null}
		</SettingsPageShell>
	);
};

export default AccountPage;
