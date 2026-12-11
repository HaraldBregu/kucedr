import React, { useState } from 'react';
import { AlertCircle, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { AuthStep } from '@/pages/start/components/AuthStep';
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
			<Dialog open={signInOpen && !signedIn} onOpenChange={setSignInOpen}>
				<DialogContent>
					<AuthStep embedded />
				</DialogContent>
			</Dialog>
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
