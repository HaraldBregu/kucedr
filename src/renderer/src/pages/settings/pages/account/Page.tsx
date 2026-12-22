import React, { useEffect, useState } from 'react';
import type { AccountUsage } from '@shared/auth_types';
import { AlertCircle, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { SignIn } from '@/components/app/SignIn';
import { Activity, type ActivityRange } from './Activity';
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
	const { state, localOnly } = useAuth();
	const [signInOpen, setSignInOpen] = useState(false);
	const [sessionBusy, setSessionBusy] = useState(false);
	const [error, setError] = useState('');
	const [activityRange, setActivityRange] = useState<ActivityRange>('untilToday');
	const signedIn = state.status === 'signedIn' && !localOnly;
	const [usage, setUsage] = useState<AccountUsage | null>(null);
	useEffect(() => {
		if (!signedIn) return setUsage(null);
		void window.auth
			.usage()
			.then(setUsage)
			.catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load usage.'));
	}, [signedIn]);

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title="Account"
				description="Manage your sign-in status."
				action={
					!signedIn ? (
						<Button type="button" size="xs" onClick={() => setSignInOpen(true)}>
							Login
						</Button>
					) : undefined
				}
			/>
			<SignIn open={signInOpen && !signedIn} onOpenChange={setSignInOpen} />
			<section className="my-2 flex flex-col gap-4">
				<ActivityHeader range={activityRange} onRangeChange={setActivityRange} />
				<Activity range={activityRange} />
			</section>
			{error ? (
				<SettingsNotice icon={AlertCircle} variant="destructive">
					{error}
				</SettingsNotice>
			) : null}
			{signedIn ? (
				<>
					<SettingsSection title="Identity">
						<SettingsPanel>
							<SettingsRow title="Status">
								<SettingsValue>Signed in</SettingsValue>
							</SettingsRow>
							<SettingsRow title="Email">
								<SettingsValue>{state.user?.email ?? 'Unavailable'}</SettingsValue>
							</SettingsRow>
							<SettingsRow title="Account ID">
								<SettingsValue>{state.user?.id ?? 'Unavailable'}</SettingsValue>
							</SettingsRow>
						</SettingsPanel>
					</SettingsSection>
					{usage ? (
						<SettingsSection title="Plan & usage">
							<SettingsPanel>
								<SettingsRow title="Monthly tokens">
									<SettingsValue>{usage.monthlyTokens.toLocaleString()}</SettingsValue>
								</SettingsRow>
								<SettingsRow title="Used this month">
									<SettingsValue>{usage.used.toLocaleString()}</SettingsValue>
								</SettingsRow>
								<SettingsRow title="Remaining">
									<SettingsValue>{usage.remaining.toLocaleString()}</SettingsValue>
								</SettingsRow>
								<SettingsRow title="Resets">
									<SettingsValue>{new Date(usage.periodEnd).toLocaleDateString()}</SettingsValue>
								</SettingsRow>
								{(
									[
										['Chat', usage.byKind.llm],
										[
											'Voice',
											usage.used - usage.byKind.llm - usage.byKind.stt - usage.byKind.image,
										],
										['Transcription', usage.byKind.stt],
										['Images', usage.byKind.image],
									] as const
								).map(([title, used]) => (
									<SettingsRow key={title} title={title}>
										<SettingsValue>{used.toLocaleString()}</SettingsValue>
									</SettingsRow>
								))}
							</SettingsPanel>
						</SettingsSection>
					) : null}
					<SettingsSection title="Session">
						<SettingsPanel>
							<SettingsRow
								title="Sign out"
								description="You can continue using Kucedr on this device after signing out."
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
														setError(cause instanceof Error ? cause.message : 'Could not sign out.')
													)
													.finally(() => setSessionBusy(false));
											})
											.catch((cause) =>
												setError(cause instanceof Error ? cause.message : 'Could not sign out.')
											);
									}}
								>
									{sessionBusy ? (
										<LoaderCircle className="animate-spin" aria-hidden="true" />
									) : null}
									Sign out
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
